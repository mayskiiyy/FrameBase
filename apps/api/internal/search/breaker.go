package search

import (
	"sync"
	"time"
)

type CircuitBreaker struct {
	mu               sync.Mutex
	failures         map[string]int
	openUntil        map[string]time.Time
	failureThreshold int
	cooldown         time.Duration
}

func NewCircuitBreaker(threshold int, cooldown time.Duration) *CircuitBreaker {
	return &CircuitBreaker{
		failures:         make(map[string]int),
		openUntil:        make(map[string]time.Time),
		failureThreshold: threshold,
		cooldown:         cooldown,
	}
}

func (cb *CircuitBreaker) Allow(providerID string) bool {
	cb.mu.Lock()
	defer cb.mu.Unlock()
	until, ok := cb.openUntil[providerID]
	if !ok {
		return true
	}
	if time.Now().After(until) {
		delete(cb.openUntil, providerID)
		cb.failures[providerID] = cb.failureThreshold - 1
		return true
	}
	return false
}

func (cb *CircuitBreaker) RecordSuccess(providerID string) {
	cb.mu.Lock()
	defer cb.mu.Unlock()
	delete(cb.failures, providerID)
	delete(cb.openUntil, providerID)
}

func (cb *CircuitBreaker) RecordFailure(providerID string) {
	cb.mu.Lock()
	defer cb.mu.Unlock()
	cb.failures[providerID]++
	if cb.failures[providerID] >= cb.failureThreshold {
		cb.openUntil[providerID] = time.Now().Add(cb.cooldown)
	}
}
