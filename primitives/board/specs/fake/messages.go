package fake

import (
	"context"
	"slices"

	"spwn.sh/primitives/board/internal/application/gateway"
	"spwn.sh/primitives/board/internal/domain"
)

// value: the board of a world where only the named project folders exist,
// kept in memory.
type Messages struct {
	channels map[string]map[domain.Channel][]string
}

func NewMessages(projects ...string) *Messages {
	m := &Messages{channels: map[string]map[domain.Channel][]string{}}
	for _, project := range projects {
		m.channels[project] = map[domain.Channel][]string{}
	}
	return m
}

func (m *Messages) Append(_ context.Context, project string, channel domain.Channel, text string) error {
	channels, exists := m.channels[project]
	if !exists {
		return gateway.ErrNoProject
	}
	channels[channel] = append(channels[channel], text)
	return nil
}

func (m *Messages) Texts(_ context.Context, project string, channel domain.Channel) ([]string, bool, error) {
	channels, exists := m.channels[project]
	if !exists {
		return nil, false, gateway.ErrNoProject
	}
	texts, found := channels[channel]
	return slices.Clone(texts), found, nil
}
