package contract

import (
	"context"

	"github.com/jterrazz/studio-station/apps/engine/permissions"
)

// invariant: one read, never a question: whether this Mac can ask its owner
// to confirm with Touch ID or the login password. It answers approved,
// cannot-ask-here, or unknown where it cannot tell, and shows nothing.

type Presence interface {
	Read(ctx context.Context) permissions.State
}
