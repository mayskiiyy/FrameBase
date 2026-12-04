package processor

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"errors"
	"fmt"
	"image"
	"image/color"
	"image/jpeg"
	"image/png"
	"io"
	"net/http"
	"os"
	"sort"

	"github.com/mayskiiyy/framebase/apps/api/internal/media/storage"
	"golang.org/x/image/draw"
	_ "golang.org/x/image/webp"
)

const (
	MaxUploadBytes = 20 * 1024 * 1024
	MaxPixels      = 40_000_000
	MaxDimension   = 12000
)

var (
	ErrUnsupportedFormat = errors.New("only JPEG, PNG, and WebP images are supported")
	ErrFileTooLarge      = errors.New("file exceeds 20 MB limit")
	ErrTooManyPixels     = errors.New("image exceeds 40 MP limit")
)

type VariantSpec struct {
	Name   string
	MaxDim int
}

var DefaultVariants = []VariantSpec{
	{Name: "thumb", MaxDim: 320},
	{Name: "small", MaxDim: 640},
	{Name: "medium", MaxDim: 1280},
	{Name: "large", MaxDim: 1920},
}

type GeneratedVariant struct {
	Label      string `json:"label"`
	StorageKey string `json:"storageKey"`
	URL        string `json:"url"`
	Width      int    `json:"width"`
	Height     int    `json:"height"`
	MimeType   string `json:"mimeType"`
	ByteSize   int64  `json:"byteSize"`
	SHA256     string `json:"sha256"`
}

type ProcessedResult struct {
	Width    int
	Height   int
	Format   string
	MimeType string
	SHA256   string
	Palette  []string
	Variants []GeneratedVariant
}

type Service struct {
	store storage.Adapter
	sem   chan struct{}
}

func NewService(store storage.Adapter, concurrency int) *Service {
	if concurrency < 1 || concurrency > 4 {
		concurrency = 2
	}
	return &Service{
		store: store,
		sem:   make(chan struct{}, concurrency),
	}
}

func (s *Service) ProcessQuarantined(ctx context.Context, quarantineKey, assetUUID string) (*ProcessedResult, error) {
	select {
	case s.sem <- struct{}{}:
		defer func() { <-s.sem }()
	case <-ctx.Done():
		return nil, ctx.Err()
	}

	f, err := s.store.Open(quarantineKey)
	if err != nil {
		return nil, err
	}
	defer func() { _ = f.Close() }()

	stat, err := f.Stat()
	if err != nil {
		return nil, err
	}
	if stat.Size() == 0 || stat.Size() > MaxUploadBytes {
		return nil, ErrFileTooLarge
	}

	header := make([]byte, 512)
	n, _ := io.ReadFull(f, header)
	sniff := http.DetectContentType(header[:n])
	if sniff != "image/jpeg" && sniff != "image/png" && sniff != "image/webp" {
		return nil, ErrUnsupportedFormat
	}

	if _, err := f.Seek(0, io.SeekStart); err != nil {
		return nil, err
	}
	cfg, format, err := image.DecodeConfig(f)
	if err != nil {
		return nil, ErrUnsupportedFormat
	}
	if cfg.Width <= 0 || cfg.Height <= 0 || cfg.Width > MaxDimension || cfg.Height > MaxDimension {
		return nil, ErrTooManyPixels
	}
	if int64(cfg.Width)*int64(cfg.Height) > MaxPixels {
		return nil, ErrTooManyPixels
	}

	if _, err := f.Seek(0, io.SeekStart); err != nil {
		return nil, err
	}
	rawBytes, err := io.ReadAll(io.LimitReader(f, MaxUploadBytes+1))
	if err != nil {
		return nil, err
	}
	if len(rawBytes) > MaxUploadBytes {
		return nil, ErrFileTooLarge
	}

	img, _, err := image.Decode(bytes.NewReader(rawBytes))
	if err != nil {
		return nil, ErrUnsupportedFormat
	}

	if format == "jpeg" {
		orient := readJPEGOrientation(rawBytes)
		img = applyOrientation(img, orient)
	}

	bounds := img.Bounds()
	origW := bounds.Dx()
	origH := bounds.Dy()
	usePNG := format == "png" && hasTransparency(img)

	outFormat := "jpeg"
	outMime := "image/jpeg"
	outExt := "jpg"
	if usePNG {
		outFormat = "png"
		outMime = "image/png"
		outExt = "png"
	}

	masterBytes, err := encodeSafe(img, usePNG)
	if err != nil {
		return nil, err
	}
	masterHash := sha256Hex(masterBytes)
	masterKey := fmt.Sprintf("originals/%s.%s", assetUUID, outExt)
	if _, err := s.store.Put(masterKey, bytes.NewReader(masterBytes)); err != nil {
		return nil, err
	}

	variants := []GeneratedVariant{
		{
			Label:      "full",
			StorageKey: masterKey,
			URL:        "/api/v1/media/" + masterKey,
			Width:      origW,
			Height:     origH,
			MimeType:   outMime,
			ByteSize:   int64(len(masterBytes)),
			SHA256:     masterHash,
		},
	}

	var palette []string
	for _, spec := range DefaultVariants {
		resized := resizeFit(img, spec.MaxDim)
		rw, rh := resized.Bounds().Dx(), resized.Bounds().Dy()
		if spec.Name == "thumb" {
			palette = extractPalette(resized, 6)
		}
		if rw == origW && rh == origH && spec.MaxDim >= origW && spec.MaxDim >= origH {
			variants = append(variants, GeneratedVariant{
				Label:      spec.Name,
				StorageKey: masterKey,
				URL:        "/api/v1/media/" + masterKey,
				Width:      rw,
				Height:     rh,
				MimeType:   outMime,
				ByteSize:   int64(len(masterBytes)),
				SHA256:     masterHash,
			})
			continue
		}
		vBytes, err := encodeSafe(resized, usePNG)
		if err != nil {
			return nil, err
		}
		vKey := fmt.Sprintf("variants/%s_%s.%s", assetUUID, spec.Name, outExt)
		if _, err := s.store.Put(vKey, bytes.NewReader(vBytes)); err != nil {
			return nil, err
		}
		variants = append(variants, GeneratedVariant{
			Label:      spec.Name,
			StorageKey: vKey,
			URL:        "/api/v1/media/" + vKey,
			Width:      rw,
			Height:     rh,
			MimeType:   outMime,
			ByteSize:   int64(len(vBytes)),
			SHA256:     sha256Hex(vBytes),
		})
	}

	return &ProcessedResult{
		Width:    origW,
		Height:   origH,
		Format:   outFormat,
		MimeType: outMime,
		SHA256:   masterHash,
		Palette:  palette,
		Variants: variants,
	}, nil
}

func encodeSafe(img image.Image, asPNG bool) ([]byte, error) {
	var buf bytes.Buffer
	if asPNG {
		enc := png.Encoder{CompressionLevel: png.BestSpeed}
		if err := enc.Encode(&buf, img); err != nil {
			return nil, err
		}
		return buf.Bytes(), nil
	}
	if err := jpeg.Encode(&buf, img, &jpeg.Options{Quality: 86}); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

func resizeFit(src image.Image, maxDim int) image.Image {
	b := src.Bounds()
	w, h := b.Dx(), b.Dy()
	if w <= maxDim && h <= maxDim {
		return src
	}
	var nw, nh int
	if w >= h {
		nw = maxDim
		nh = max(1, (h*maxDim)/w)
	} else {
		nh = maxDim
		nw = max(1, (w*maxDim)/h)
	}
	dst := image.NewRGBA(image.Rect(0, 0, nw, nh))
	draw.BiLinear.Scale(dst, dst.Bounds(), src, b, draw.Over, nil)
	return dst
}

func hasTransparency(img image.Image) bool {
	b := img.Bounds()
	stepX := max(1, b.Dx()/32)
	stepY := max(1, b.Dy()/32)
	for y := b.Min.Y; y < b.Max.Y; y += stepY {
		for x := b.Min.X; x < b.Max.X; x += stepX {
			_, _, _, a := img.At(x, y).RGBA()
			if a < 0xffff {
				return true
			}
		}
	}
	return false
}

func extractPalette(img image.Image, count int) []string {
	b := img.Bounds()
	buckets := make(map[uint32]int)
	stepX := max(1, b.Dx()/36)
	stepY := max(1, b.Dy()/36)
	for y := b.Min.Y; y < b.Max.Y; y += stepY {
		for x := b.Min.X; x < b.Max.X; x += stepX {
			c := color.NRGBAModel.Convert(img.At(x, y)).(color.NRGBA)
			if c.A < 128 {
				continue
			}
			qr := (uint32(c.R) >> 5) << 5
			qg := (uint32(c.G) >> 5) << 5
			qb := (uint32(c.B) >> 5) << 5
			key := (qr << 16) | (qg << 8) | qb
			buckets[key]++
		}
	}
	type entry struct {
		key   uint32
		count int
	}
	list := make([]entry, 0, len(buckets))
	for k, v := range buckets {
		list = append(list, entry{key: k, count: v})
	}
	sort.Slice(list, func(i, j int) bool { return list[i].count > list[j].count })
	if len(list) > count {
		list = list[:count]
	}
	out := make([]string, 0, len(list))
	for _, it := range list {
		r := (it.key >> 16) & 0xff
		g := (it.key >> 8) & 0xff
		bl := it.key & 0xff
		out = append(out, fmt.Sprintf("#%02X%02X%02X", r, g, bl))
	}
	return out
}

func sha256Hex(data []byte) string {
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:])
}

func readJPEGOrientation(data []byte) int {
	if len(data) < 12 || data[0] != 0xFF || data[1] != 0xD8 {
		return 1
	}
	pos := 2
	for pos+4 < len(data) {
		if data[pos] != 0xFF {
			break
		}
		marker := data[pos+1]
		if marker == 0xDA || marker == 0xD9 {
			break
		}
		segLen := int(binary.BigEndian.Uint16(data[pos+2 : pos+4]))
		if segLen < 2 || pos+2+segLen > len(data) {
			break
		}
		if marker == 0xE1 && segLen > 14 && string(data[pos+4:pos+10]) == "Exif\x00\x00" {
			tiff := data[pos+10 : pos+2+segLen]
			return parseTIFFOrientation(tiff)
		}
		pos += 2 + segLen
	}
	return 1
}

func parseTIFFOrientation(tiff []byte) int {
	if len(tiff) < 8 {
		return 1
	}
	var order binary.ByteOrder
	switch string(tiff[:2]) {
	case "II":
		order = binary.LittleEndian
	case "MM":
		order = binary.BigEndian
	default:
		return 1
	}
	ifdOffset := int(order.Uint32(tiff[4:8]))
	if ifdOffset < 8 || ifdOffset+2 > len(tiff) {
		return 1
	}
	entries := int(order.Uint16(tiff[ifdOffset : ifdOffset+2]))
	for i := 0; i < entries; i++ {
		off := ifdOffset + 2 + i*12
		if off+12 > len(tiff) {
			break
		}
		tag := order.Uint16(tiff[off : off+2])
		if tag == 0x0112 {
			val := int(order.Uint16(tiff[off+8 : off+10]))
			if val >= 1 && val <= 8 {
				return val
			}
			return 1
		}
	}
	return 1
}

func applyOrientation(img image.Image, orient int) image.Image {
	if orient <= 1 || orient > 8 {
		return img
	}
	b := img.Bounds()
	w, h := b.Dx(), b.Dy()
	switch orient {
	case 3:
		dst := image.NewNRGBA(image.Rect(0, 0, w, h))
		for y := 0; y < h; y++ {
			for x := 0; x < w; x++ {
				dst.Set(w-1-x, h-1-y, img.At(b.Min.X+x, b.Min.Y+y))
			}
		}
		return dst
	case 6:
		dst := image.NewNRGBA(image.Rect(0, 0, h, w))
		for y := 0; y < h; y++ {
			for x := 0; x < w; x++ {
				dst.Set(h-1-y, x, img.At(b.Min.X+x, b.Min.Y+y))
			}
		}
		return dst
	case 8:
		dst := image.NewNRGBA(image.Rect(0, 0, h, w))
		for y := 0; y < h; y++ {
			for x := 0; x < w; x++ {
				dst.Set(y, w-1-x, img.At(b.Min.X+x, b.Min.Y+y))
			}
		}
		return dst
	default:
		return img
	}
}

func CopyQuarantineStream(store storage.Adapter, key string, src io.Reader, maxBytes int64) (int64, error) {
	limited := io.LimitReader(src, maxBytes+1)
	n, err := store.Put(key, limited)
	if err != nil {
		return 0, err
	}
	if n > maxBytes {
		_ = store.Delete(key)
		return 0, ErrFileTooLarge
	}
	return n, nil
}

func RemoveQuietly(path string) {
	_ = os.Remove(path)
}
