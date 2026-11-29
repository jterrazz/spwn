package process

import (
	"context"

	"github.com/jterrazz/studio-station/apps/engine/permissions"
)

// invariant: the engine reads its Mac's Local Network permission before its
// socket opens, bounded to a second, so its first hello carries it; macOS
// asks the owner on that Mac's screen at the first read it refuses. A read
// that does not end in time reads as one that cannot tell. How a refusal's
// age is judged is the permissions family's (permissions.Settled).
func (d *Engine) readLocalNetwork(ctx context.Context) {
	if d.o.LocalNetwork == nil {
		return
	}
	ctx, cancel := context.WithTimeout(ctx, permissions.LocalNetworkBound)
	defer cancel()
	read := d.o.LocalNetwork(ctx)
	if ctx.Err() != nil {
		read = permissions.Unknown
	}
	now := d.h.Now()
	read = permissions.Settled(read, now.Sub(d.started))
	d.mu.Lock()
	d.keepPermission(permissions.LocalNetwork, read)
	d.localNetworkAt = now
	d.mu.Unlock()
}

func (d *Engine) keepPermission(id permissions.ID, read permissions.State) {
	if d.permissions == nil {
		d.permissions = map[permissions.ID]permissions.State{}
	}
	d.permissions[id] = read
}

// invariant: the engine reads the permission again when the family says it
// is due (permissions.Due).
func (d *Engine) rereadLocalNetwork(ctx context.Context) {
	due := false
	d.locked(func() {
		due = permissions.Due(d.permissions[permissions.LocalNetwork], d.h.Now().Sub(d.localNetworkAt))
	})
	if due {
		d.readLocalNetwork(ctx)
	}
}
