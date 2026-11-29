package fake

import (
	"context"

	"github.com/jterrazz/studio-station/apps/engine/permissions"
	"github.com/jterrazz/studio-station/apps/engine/world"
)

// invariant: the presence read of one Mac of the world is the world's own
// presence, and a world that says nothing of it reads unknown: a Mac that
// says absent cannot ask, and one that says its owner gives or refuses
// can, whatever he then answers.

type Presence struct {
	w   *world.World
	mac string
}

func PresenceOf(w *world.World, mac string) *Presence { return &Presence{w: w, mac: mac} }

func (p *Presence) Read(context.Context) permissions.State {
	p.w.Lock()
	defer p.w.Unlock()
	switch p.w.Mac(p.mac).Presence {
	case world.PresenceAbsent:
		return permissions.CannotAskHere
	case world.PresenceGiven, world.PresenceRefused:
		return permissions.Approved
	}
	return permissions.Unknown
}
