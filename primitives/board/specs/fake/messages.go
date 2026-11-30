package fake

import (
	"context"
	"slices"
	"sync"

	"spwn.sh/primitives/board/internal/application/gateway"
	"spwn.sh/primitives/board/internal/domain"
)

// value: the board of a computer where only the named project folders exist, kept in memory.
type Messages struct {
	mu       sync.Mutex
	channels map[string]map[domain.Channel][]string
	posted   chan struct{}
	unread   bool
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
	m.posted, m.unread = make(chan struct{}), true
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
	m.unread = false
	return slices.Clone(texts), found, nil
}

// invariant: it returns at once when a post landed since the last read, and otherwise at the next post to any
// channel: a post made between a read and this wait is never missed.
func (m *Messages) Changed(ctx context.Context, _ string, _ domain.Channel) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	posted := m.next()
	if posted == nil {
		return nil
	}
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-posted:
		return nil
	}
}

// value: nil when a post landed since the last read, or else what the next post closes.
func (m *Messages) next() chan struct{} {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.unread {
		return nil
	}
	return m.posted
}
