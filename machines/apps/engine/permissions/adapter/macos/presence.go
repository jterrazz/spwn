package macos

import (
	"context"

	"github.com/jterrazz/studio-station/apps/engine/permissions"
)

// invariant: the one place the engine reads whether its Mac can confirm
// its owner's presence: LocalAuthentication's own answer, which shows
// nothing. A build that cannot reach it (no cgo, off a Mac) reads unknown,
// never approved.

type Presence struct {
	Askable func() (askable, known bool)
}

func (p Presence) Read(context.Context) permissions.State {
	askable, known := p.Askable()
	switch {
	case !known:
		return permissions.Unknown
	case askable:
		return permissions.Approved
	}
	return permissions.CannotAskHere
}
