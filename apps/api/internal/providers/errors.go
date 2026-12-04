package providers

import "errors"

var (
	ErrUnsupported      = errors.New("provider capability unsupported")
	ErrProviderDisabled = errors.New("provider is disabled")
	ErrAssetNotFound    = errors.New("asset not found")
)
