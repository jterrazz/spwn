package contract

import (
	"context"

	"github.com/jterrazz/studio-station/apps/engine/permissions"
)

type LocalNetwork interface {
	// value: one read of macOS's Local Network permission of this process,
	// now: approved, refused, or unknown where it cannot tell; never
	// checking, which is the family's judgement of a refusal's age.
	Read(ctx context.Context) permissions.State
}
