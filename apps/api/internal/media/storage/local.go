package storage

import (
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
)

var ErrInvalidStorageKey = errors.New("invalid storage key")

type Adapter interface {
	Put(key string, r io.Reader) (int64, error)
	Open(key string) (*os.File, error)
	Delete(key string) error
	FullPath(key string) (string, error)
}

type LocalStorage struct {
	root string
}

func NewLocalStorage(root string) (*LocalStorage, error) {
	absRoot, err := filepath.Abs(root)
	if err != nil {
		return nil, err
	}
	for _, sub := range []string{"quarantine", "originals", "variants", "avatars", "temporary"} {
		if err := os.MkdirAll(filepath.Join(absRoot, sub), 0o750); err != nil {
			return nil, err
		}
	}
	return &LocalStorage{root: absRoot}, nil
}

func (s *LocalStorage) FullPath(key string) (string, error) {
	cleaned := filepath.Clean(filepath.FromSlash(key))
	if cleaned == "." || strings.HasPrefix(cleaned, "..") || filepath.IsAbs(cleaned) {
		return "", ErrInvalidStorageKey
	}
	full := filepath.Join(s.root, cleaned)
	rel, err := filepath.Rel(s.root, full)
	if err != nil || strings.HasPrefix(rel, "..") {
		return "", ErrInvalidStorageKey
	}
	return full, nil
}

func (s *LocalStorage) Put(key string, r io.Reader) (int64, error) {
	full, err := s.FullPath(key)
	if err != nil {
		return 0, err
	}
	if err := os.MkdirAll(filepath.Dir(full), 0o750); err != nil {
		return 0, err
	}
	f, err := os.OpenFile(full, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o640)
	if err != nil {
		return 0, err
	}
	n, copyErr := io.Copy(f, r)
	closeErr := f.Close()
	if copyErr != nil {
		_ = os.Remove(full)
		return 0, copyErr
	}
	if closeErr != nil {
		_ = os.Remove(full)
		return 0, closeErr
	}
	return n, nil
}

func (s *LocalStorage) Open(key string) (*os.File, error) {
	full, err := s.FullPath(key)
	if err != nil {
		return nil, err
	}
	return os.Open(full)
}

func (s *LocalStorage) Delete(key string) error {
	full, err := s.FullPath(key)
	if err != nil {
		return err
	}
	err = os.Remove(full)
	if err != nil && !os.IsNotExist(err) {
		return fmt.Errorf("remove %s: %w", key, err)
	}
	return nil
}
