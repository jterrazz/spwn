package fake

import (
	"context"

	"github.com/jterrazz/studio-station/apps/engine/permissions"
	"github.com/jterrazz/studio-station/apps/engine/world"
)

type LocalNetwork struct {
	// invariant: the Local Network permission of one Mac of the world: its
	// read is the world's, so the event permission moves it.
	w   *world.World
	mac string
}

func LocalNetworkOf(w *world.World, mac string) *LocalNetwork {
	return &LocalNetwork{w: w, mac: mac}
}

func (l *LocalNetwork) Read(context.Context) permissions.State {
	l.w.Lock()
	defer l.w.Unlock()
	if s, told := l.w.Mac(l.mac).Permissions[permissions.LocalNetwork]; told {
		return s
	}
	return permissions.Unknown
}
