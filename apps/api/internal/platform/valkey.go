package platform

import (
	"context"
	"sync"
	"time"

	"github.com/valkey-io/valkey-go"
)

type ValkeyStore struct {
	mu          sync.Mutex
	addr        string
	password    string
	db          int
	lastAttempt time.Time
	client      valkey.Client
}

func NewValkeyStore(addr, password string, db int) (*ValkeyStore, error) {
	store := &ValkeyStore{
		addr:     addr,
		password: password,
		db:       db,
	}
	if addr == "" {
		return store, nil
	}
	if err := store.connect(); err != nil {
		return store, err
	}
	return store, nil
}

func (v *ValkeyStore) connect() error {
	client, err := valkey.NewClient(valkey.ClientOption{
		InitAddress:  []string{v.addr},
		Password:     v.password,
		SelectDB:     v.db,
		Dialer:       netDialer(),
		DisableCache: true,
	})
	if err != nil {
		return err
	}
	v.client = client
	return nil
}

func (v *ValkeyStore) ensureClient() valkey.Client {
	if v == nil || v.addr == "" {
		return nil
	}
	v.mu.Lock()
	defer v.mu.Unlock()
	if v.client != nil {
		return v.client
	}
	if time.Since(v.lastAttempt) < 10*time.Second {
		return nil
	}
	v.lastAttempt = time.Now()
	_ = v.connect()
	return v.client
}

func (v *ValkeyStore) Ping(ctx context.Context) error {
	client := v.ensureClient()
	if client == nil {
		return context.DeadlineExceeded
	}
	c, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	return client.Do(c, client.B().Ping().Build()).Error()
}

func (v *ValkeyStore) Get(ctx context.Context, key string) ([]byte, error) {
	client := v.ensureClient()
	if client == nil {
		return nil, context.DeadlineExceeded
	}
	c, cancel := context.WithTimeout(ctx, 500*time.Millisecond)
	defer cancel()
	return client.Do(c, client.B().Get().Key(key).Build()).AsBytes()
}

func (v *ValkeyStore) Set(ctx context.Context, key string, val []byte, ttl time.Duration) error {
	client := v.ensureClient()
	if client == nil {
		return nil
	}
	c, cancel := context.WithTimeout(ctx, 500*time.Millisecond)
	defer cancel()
	return client.Do(c, client.B().Set().Key(key).Value(string(val)).Ex(ttl).Build()).Error()
}

func (v *ValkeyStore) SearchCacheVersion(ctx context.Context) string {
	if v == nil || v.ensureClient() == nil {
		return "0"
	}
	raw, err := v.Get(ctx, "fb:search:ver")
	if err != nil || len(raw) == 0 {
		return "1"
	}
	return string(raw)
}

func (v *ValkeyStore) BumpSearchCacheVersion(ctx context.Context) {
	client := v.ensureClient()
	if client == nil {
		return
	}
	c, cancel := context.WithTimeout(ctx, 500*time.Millisecond)
	defer cancel()
	_ = client.Do(c, client.B().Incr().Key("fb:search:ver").Build()).Error()
}

func (v *ValkeyStore) Close() {
	if v == nil {
		return
	}
	v.mu.Lock()
	defer v.mu.Unlock()
	if v.client != nil {
		v.client.Close()
		v.client = nil
	}
}
