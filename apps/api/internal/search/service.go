package search

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"strings"
	"sync"
	"time"

	"github.com/mayskiiyy/framebase/apps/api/internal/licensing"
	"github.com/mayskiiyy/framebase/apps/api/internal/platform"
	"github.com/mayskiiyy/framebase/apps/api/internal/providers"
	"golang.org/x/sync/singleflight"
)

type Response struct {
	Items              []providers.ImageAsset `json:"items"`
	NextCursor         *string                `json:"nextCursor"`
	HasMore            bool                   `json:"hasMore"`
	Partial            bool                   `json:"partial"`
	ProviderStatuses   map[string]string      `json:"providerStatuses"`
	AppliedFilters     map[string]any         `json:"appliedFilters"`
	UnsupportedFilters []string               `json:"unsupportedFilters"`
	RequestID          string                 `json:"requestId"`
}

type localCacheEntry struct {
	resp      Response
	expiresAt time.Time
}

type Service struct {
	registry *providers.Registry
	valkey   *platform.ValkeyStore
	breaker  *CircuitBreaker
	sf       singleflight.Group
	l1Mu     sync.RWMutex
	l1Cache  map[string]localCacheEntry
}

func NewService(registry *providers.Registry, valkey *platform.ValkeyStore) *Service {
	return &Service{
		registry: registry,
		valkey:   valkey,
		breaker:  NewCircuitBreaker(3, 30*time.Second),
		l1Cache:  make(map[string]localCacheEntry, 64),
	}
}

func (s *Service) Search(ctx context.Context, req providers.SearchRequest, requestID string) (Response, error) {
	if req.Limit <= 0 || req.Limit > 60 {
		req.Limit = 48
	}
	ver := "0"
	if s.valkey != nil {
		ver = s.valkey.SearchCacheVersion(ctx)
	}
	cacheKey := buildCacheKey(req, ver)
	if cacheKey != "" {
		if cached, ok := s.getL1(cacheKey); ok {
			cached.RequestID = requestID
			return cached, nil
		}
	}
	if s.valkey != nil && cacheKey != "" {
		if raw, err := s.valkey.Get(ctx, cacheKey); err == nil && len(raw) > 0 {
			var cached Response
			if err := json.Unmarshal(raw, &cached); err == nil {
				s.setL1(cacheKey, cached)
				cached.RequestID = requestID
				return cached, nil
			}
		}
	}

	val, err, _ := s.sf.Do(cacheKey, func() (any, error) {
		return s.executeSearch(ctx, req, cacheKey)
	})
	if err != nil {
		return Response{}, err
	}
	res := val.(Response)
	res.RequestID = requestID
	return res, nil
}

func (s *Service) executeSearch(ctx context.Context, req providers.SearchRequest, cacheKey string) (Response, error) {
	budgetCtx, cancel := context.WithTimeout(ctx, 8*time.Second)
	defer cancel()

	active := s.registry.ActiveProviders(req.Providers)
	cursorState := DecodeCursor(req.Cursor)
	statuses := make(map[string]string, len(active))
	buckets := make([]Bucket, len(active))

	var (
		mu      sync.Mutex
		wg      sync.WaitGroup
		partial bool
	)

	perProviderLimit := 10
	if len(active) <= 3 {
		perProviderLimit = 18
	}

	for i, entry := range active {
		id := entry.Adapter.ID()
		if !s.breaker.Allow(id) {
			mu.Lock()
			statuses[id] = "circuit_open"
			partial = true
			mu.Unlock()
			continue
		}

		pCursor := cursorState.Providers[id]
		if req.Cursor != "" && pCursor == "" {
			mu.Lock()
			statuses[id] = "exhausted"
			mu.Unlock()
			continue
		}

		wg.Add(1)
		go func(idx int, regEntry *providers.RegisteredProvider, cur string) {
			defer wg.Done()
			pid := regEntry.Adapter.ID()
			pCtx, pCancel := context.WithTimeout(budgetCtx, 4*time.Second)
			defer pCancel()

			pReq := req
			pReq.Cursor = cur
			pReq.Limit = perProviderLimit

			result, err := regEntry.Adapter.Search(pCtx, pReq)
			mu.Lock()
			defer mu.Unlock()
			if err != nil {
				if err == providers.ErrProviderDisabled {
					statuses[pid] = "disabled"
					return
				}
				s.breaker.RecordFailure(pid)
				statuses[pid] = "error"
				partial = true
				return
			}

			s.breaker.RecordSuccess(pid)
			statuses[pid] = "ok"
			buckets[idx] = Bucket{
				ProviderID: pid,
				Weight:     regEntry.Weight,
				Items:      result.Items,
			}
			if result.HasMore && result.NextCursor != "" {
				cursorState.Providers[pid] = result.NextCursor
			} else {
				delete(cursorState.Providers, pid)
			}
		}(i, entry, pCursor)
	}
	wg.Wait()

	seen := make(map[string]struct{}, req.Limit*2)
	filteredBuckets := make([]Bucket, 0, len(buckets))
	for _, b := range buckets {
		if len(b.Items) == 0 {
			continue
		}
		filtered := FilterAndDeduplicate(b.Items, req, seen)
		if len(filtered) > 0 {
			filteredBuckets = append(filteredBuckets, Bucket{
				ProviderID: b.ProviderID,
				Weight:     b.Weight,
				Items:      filtered,
			})
		}
	}

	merged := WeightedMerge(filteredBuckets, req.Limit)
	nextEncoded := EncodeCursor(cursorState)
	var nextPtr *string
	hasMore := false
	if nextEncoded != "" && len(merged) > 0 {
		nextPtr = &nextEncoded
		hasMore = true
	}

	resp := Response{
		Items:              merged,
		NextCursor:         nextPtr,
		HasMore:            hasMore,
		Partial:            partial,
		ProviderStatuses:   statuses,
		AppliedFilters:     appliedFilterMap(req),
		UnsupportedFilters: []string{},
	}

	if cacheKey != "" && len(merged) > 0 && !partial {
		s.setL1(cacheKey, resp)
		if s.valkey != nil {
			if encoded, err := json.Marshal(resp); err == nil {
				_ = s.valkey.Set(ctx, cacheKey, encoded, 15*time.Minute)
			}
		}
	}

	return resp, nil
}

func (s *Service) GetAsset(ctx context.Context, compositeID string) (*providers.ImageAsset, error) {
	providerID, externalID, ok := splitCompositeID(compositeID)
	if !ok {
		return nil, providers.ErrAssetNotFound
	}
	entry, found := s.registry.Get(providerID)
	if !found || !entry.Enabled || !entry.Approved {
		return nil, providers.ErrAssetNotFound
	}
	pCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	return entry.Adapter.GetAsset(pCtx, externalID)
}

func (s *Service) GetAttribution(ctx context.Context, compositeID string) (licensing.Attribution, error) {
	asset, err := s.GetAsset(ctx, compositeID)
	if err != nil {
		return licensing.Attribution{}, err
	}
	title := ""
	if asset.Title != nil {
		title = *asset.Title
	}
	author := ""
	if asset.AuthorName != nil {
		author = *asset.AuthorName
	}
	return licensing.BuildAttribution(title, author, asset.OriginalSource, asset.SourcePageURL, asset.License), nil
}

func (s *Service) GetSimilar(ctx context.Context, compositeID string, requestID string) (Response, error) {
	asset, err := s.GetAsset(ctx, compositeID)
	if err != nil {
		return Response{}, err
	}
	query := ""
	if len(asset.Tags) > 0 {
		limit := 3
		if len(asset.Tags) < limit {
			limit = len(asset.Tags)
		}
		query = strings.Join(asset.Tags[:limit], " ")
	} else if asset.Title != nil {
		query = *asset.Title
	}
	if strings.TrimSpace(query) == "" {
		query = "nature"
	}
	res, err := s.Search(ctx, providers.SearchRequest{
		Query:      query,
		Limit:      12,
		SafeSearch: true,
	}, requestID)
	if err != nil {
		return Response{}, err
	}
	filtered := make([]providers.ImageAsset, 0, len(res.Items))
	for _, it := range res.Items {
		if it.ID != asset.ID {
			filtered = append(filtered, it)
		}
	}
	res.Items = filtered
	return res, nil
}

func splitCompositeID(raw string) (string, string, bool) {
	idx := strings.IndexByte(raw, ':')
	if idx <= 0 || idx >= len(raw)-1 {
		return "", "", false
	}
	return raw[:idx], raw[idx+1:], true
}

func (s *Service) InvalidateCache(ctx context.Context) {
	s.l1Mu.Lock()
	s.l1Cache = make(map[string]localCacheEntry, 64)
	s.l1Mu.Unlock()
	if s.valkey != nil {
		s.valkey.BumpSearchCacheVersion(ctx)
	}
}

func (s *Service) getL1(key string) (Response, bool) {
	s.l1Mu.RLock()
	entry, ok := s.l1Cache[key]
	s.l1Mu.RUnlock()
	if !ok || time.Now().After(entry.expiresAt) {
		return Response{}, false
	}
	return entry.resp, true
}

func (s *Service) setL1(key string, resp Response) {
	s.l1Mu.Lock()
	defer s.l1Mu.Unlock()
	if len(s.l1Cache) >= 256 {
		now := time.Now()
		for k, v := range s.l1Cache {
			if now.After(v.expiresAt) {
				delete(s.l1Cache, k)
			}
		}
		if len(s.l1Cache) >= 256 {
			for k := range s.l1Cache {
				delete(s.l1Cache, k)
				break
			}
		}
	}
	s.l1Cache[key] = localCacheEntry{
		resp:      resp,
		expiresAt: time.Now().Add(12 * time.Minute),
	}
}

func (s *Service) WarmCache(ctx context.Context) int {
	totalWarmed := 0
	cursor := ""
	for page := 0; page < 10 && totalWarmed < 520; page++ {
		if ctx.Err() != nil {
			return totalWarmed
		}
		resp, err := s.Search(ctx, providers.SearchRequest{
			Query:      "architecture nature cosmos",
			Cursor:     cursor,
			Limit:      60,
			SafeSearch: true,
		}, "warm-discover")
		if err != nil || len(resp.Items) == 0 {
			break
		}
		totalWarmed += len(resp.Items)
		if !resp.HasMore || resp.NextCursor == nil || *resp.NextCursor == "" {
			break
		}
		cursor = *resp.NextCursor
	}

	categories := []string{"architecture", "nature", "space", "painting", "botany", "minimalism", "portrait"}
	for _, cat := range categories {
		if ctx.Err() != nil {
			break
		}
		resp, err := s.Search(ctx, providers.SearchRequest{
			Query:      cat,
			Limit:      48,
			SafeSearch: true,
		}, "warm-cat")
		if err == nil {
			totalWarmed += len(resp.Items)
		}
	}
	return totalWarmed
}

func buildCacheKey(req providers.SearchRequest, ver string) string {
	raw := fmt.Sprintf("v=%s|q=%s|c=%s|l=%d|mt=%s|o=%s|lic=%s|com=%s|fmt=%s|ss=%v|p=%s",
		ver,
		strings.ToLower(strings.TrimSpace(req.Query)),
		req.Cursor,
		req.Limit,
		req.MediaType,
		req.Orientation,
		req.License,
		req.Commercial,
		req.Format,
		req.SafeSearch,
		strings.Join(req.Providers, ","),
	)
	sum := sha256.Sum256([]byte(raw))
	return "fb:search:" + hex.EncodeToString(sum[:16])
}

func appliedFilterMap(req providers.SearchRequest) map[string]any {
	out := map[string]any{
		"safeSearch": req.SafeSearch,
	}
	if req.MediaType != "" {
		out["mediaType"] = req.MediaType
	}
	if req.Orientation != "" {
		out["orientation"] = req.Orientation
	}
	if req.License != "" {
		out["license"] = req.License
	}
	if req.Commercial != "" {
		out["commercial"] = req.Commercial
	}
	if req.Format != "" {
		out["format"] = req.Format
	}
	if len(req.Providers) > 0 {
		out["providers"] = req.Providers
	}
	return out
}
