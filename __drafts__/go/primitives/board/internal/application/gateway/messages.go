package gateway

import (
	"context"
	"errors"

	"spwn.sh/primitives/board/internal/domain"
)

var ErrNoProject = errors.New("the project folder does not exist")

// value: where a project keeps the messages of its channels.
type Messages interface {
	// invariant: a message is added after every message its channel holds,
	// and none is ever rewritten.
	Append(ctx context.Context, project string, channel domain.Channel, text string) error
	// invariant: found is false for a channel nothing was posted to.
	Texts(ctx context.Context, project string, channel domain.Channel) (texts []string, found bool, err error)
	// invariant: it returns once the channel may hold a message it did not hold when it was called, and returns the
	// context's error, and nothing more, once the context ends.
	Changed(ctx context.Context, project string, channel domain.Channel) error
}
