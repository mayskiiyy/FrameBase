package providers

import (
	"sync"
)

type RegisteredProvider struct {
	Adapter  Provider
	Enabled  bool
	Approved bool
	Weight   int
}

type Registry struct {
	mu               sync.RWMutex
	order            []string
	entries          map[string]*RegisteredProvider
	unsplashApproved bool
}

func NewRegistry(unsplashApproved bool) *Registry {
	return &Registry{
		entries:          make(map[string]*RegisteredProvider),
		unsplashApproved: unsplashApproved,
	}
}

func (r *Registry) Register(adapter Provider, enabled bool, approved bool) {
	r.mu.Lock()
	defer r.mu.Unlock()
	id := adapter.ID()
	if id == "unsplash" && !r.unsplashApproved {
		enabled = false
		approved = false
	}
	if _, exists := r.entries[id]; !exists {
		r.order = append(r.order, id)
	}
	r.entries[id] = &RegisteredProvider{
		Adapter:  adapter,
		Enabled:  enabled,
		Approved: approved,
		Weight:   adapter.Weight(),
	}
}

func (r *Registry) List() []ProviderInfo {
	r.mu.RLock()
	defer r.mu.RUnlock()
	out := make([]ProviderInfo, 0, len(r.order))
	for _, id := range r.order {
		e := r.entries[id]
		out = append(out, ProviderInfo{
			ID:           id,
			Name:         e.Adapter.Name(),
			Enabled:      e.Enabled,
			Approved:     e.Approved,
			Weight:       e.Weight,
			Capabilities: e.Adapter.Capabilities(),
		})
	}
	return out
}

func (r *Registry) Get(id string) (*RegisteredProvider, bool) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	e, ok := r.entries[id]
	return e, ok
}

func (r *Registry) ActiveProviders(filter []string) []*RegisteredProvider {
	r.mu.RLock()
	defer r.mu.RUnlock()

	filterSet := make(map[string]struct{}, len(filter))
	for _, f := range filter {
		if f != "" {
			filterSet[f] = struct{}{}
		}
	}

	out := make([]*RegisteredProvider, 0, len(r.order))
	for _, id := range r.order {
		e := r.entries[id]
		if id == "unsplash" && !r.unsplashApproved {
			continue
		}
		if !e.Enabled || !e.Approved {
			continue
		}
		if len(filterSet) > 0 {
			if _, ok := filterSet[id]; !ok {
				continue
			}
		}
		out = append(out, e)
	}
	return out
}
