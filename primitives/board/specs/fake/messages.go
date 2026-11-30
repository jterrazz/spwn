package fake

import (
	"context"
	"slices"
	"sync"
	"time"

	"spwn.sh/primitives/board/internal/application/gateway"
	"spwn.sh/primitives/board/internal/domain"
)

// value: the board of a computer where only the named project folders exist, kept in memory.
type Messages struct {
	mu       sync.Mutex
	channels map[string]map[domain.Channel][]string
	posted   chan struct{}
}

func NewMessages(projects ...string) *Messages {
	m := &Messages{channels: map[string]map[domain.Channel][]string{}, posted: make(chan struct{})}
	for _, project := range projects {
		m.channels[project] = map[domain.Channel][]string{}
	}
	return m
}

func (m *Messages) Append(_ context.Context, project string, channel domain.Channel, text string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	channels, exists := m.channels[project]
	if !exists {
		return gateway.ErrNoProject
	}
	channels[channel] = append(channels[channel], text)
	close(m.posted)
	m.posted = make(chan struct{})
	return nil
}

func (m *Messages) Texts(_ context.Context, project string, channel domain.Channel) ([]string, bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	channels, exists := m.channels[project]
	if !exists {
		return nil, false, gateway.ErrNoProject
	}
	texts, found := channels[channel]
	return slices.Clone(texts), found, nil
}

// invariant: it returns at the next post to any channel, or after a beat, as a folder read again would: a post made
// between a read and this wait is never missed.
func (m *Messages) Changed(ctx context.Context, _ string, _ domain.Channel) error {
	m.mu.Lock()
	posted := m.posted
	m.mu.Unlock()
	beat := time.NewTimer(10 * time.Millisecond)
	defer beat.Stop()
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-posted:
	case <-beat.C:
	}
	return nil
}
