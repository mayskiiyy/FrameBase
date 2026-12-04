package platform

import (
	"context"
	"time"

	"github.com/valkey-io/valkey-go"
)

type ValkeyStore struct {
	client valkey.Client
}

func NewValkeyStore(addr, password string, db int) (*ValkeyStore, error) {
	if addr == "" {
		return &ValkeyStore{}, nil
	}
	client, err := valkey.NewClient(valkey.ClientOption{
		InitAddress:  []string{addr},
		Password:     password,
		SelectDB:     db,
		Dialer:       netDialer(),
		DisableCache: true,
	})
	if err != nil {
		return nil, err
	}
	return &ValkeyStore{client: client}, nil
}

func (v *ValkeyStore) Ping(ctx context.Context) error {
	if v == nil || v.client == nil {
		return context.DeadlineExceeded
	}
	c, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	return v.client.Do(c, v.client.B().Ping().Build()).Error()
}

func (v *ValkeyStore) Get(ctx context.Context, key string) ([]byte, error) {
	if v == nil || v.client == nil {
		return nil, context.DeadlineExceeded
	}
	c, cancel := context.WithTimeout(ctx, 500*time.Millisecond)
	defer cancel()
	return v.client.Do(c, v.client.B().Get().Key(key).Build()).AsBytes()
}

func (v *ValkeyStore) Set(ctx context.Context, key string, val []byte, ttl time.Duration) error {
	if v == nil || v.client == nil {
		return nil
	}
	c, cancel := context.WithTimeout(ctx, 500*time.Millisecond)
	defer cancel()
	return v.client.Do(c, v.client.B().Set().Key(key).Value(string(val)).Ex(ttl).Build()).Error()
}

func (v *ValkeyStore) SearchCacheVersion(ctx context.Context) string {
	if v == nil || v.client == nil {
		return "0"
	}
	raw, err := v.Get(ctx, "fb:search:ver")
	if err != nil || len(raw) == 0 {
		return "1"
	}
	return string(raw)
}

func (v *ValkeyStore) BumpSearchCacheVersion(ctx context.Context) {
	if v == nil || v.client == nil {
		return
	}
	c, cancel := context.WithTimeout(ctx, 500*time.Millisecond)
	defer cancel()
	_ = v.client.Do(c, v.client.B().Incr().Key("fb:search:ver").Build()).Error()
}

func (v *ValkeyStore) Close() {
	if v != nil && v.client != nil {
		v.client.Close()
	}
}
