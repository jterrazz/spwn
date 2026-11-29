package process

import (
	"context"

	"github.com/jterrazz/studio-station/apps/engine/permissions"
)

// invariant: the engine reads its Mac's Local Network permission before its
// socket opens, bounded to a second, so its first hello carries it; macOS
// asks the owner on that Mac's screen at the first read it refuses. A read
// that does not end in time reads as one that cannot tell. How a refusal's
// age is judged is the permissions family's (permissions.Settled). An
// engine started over ssh sends no datagram: macOS charges it to sshd, asks
// no one and never lets it through, so its read is cannot-ask-here.
func (d *Engine) readLocalNetwork(ctx context.Context) {
	if d.o.LocalNetwork == nil {
		return
	}
	now := d.h.Now()
	if d.o.OverSSH {
		d.mu.Lock()
		d.keepPermission(permissions.LocalNetwork, permissions.CannotAskHere)
		d.localNetworkAt = now
		d.mu.Unlock()
		return
	}
	ctx, cancel := context.WithTimeout(ctx, permissions.LocalNetworkBound)
	defer cancel()
	read := d.o.LocalNetwork(ctx)
	if ctx.Err() != nil {
		read = permissions.Unknown
	}
	now = d.h.Now()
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

// invariant: whether this Mac can ask its owner's presence is read at the
// engine's start and again every 30 s, since a session opens and closes
// under a running engine; the read shows nothing.
func (d *Engine) readPresence(ctx context.Context) {
	if d.o.Presence == nil {
		return
	}
	now := d.h.Now()
	due := false
	d.locked(func() { due = d.presenceAt.IsZero() || now.Sub(d.presenceAt) >= permissions.PresenceEvery })
	if !due {
		return
	}
	read := d.o.Presence(ctx)
	d.mu.Lock()
	d.keepPermission(permissions.TouchID, read)
	d.presenceAt = now
	d.mu.Unlock()
}

// invariant: what an app told the engine of a permission it holds is kept
// as told, in memory alone: an engine that starts again knows nothing of it
// until the app tells it again, and says unknown meanwhile.

func (d *Engine) TellPermission(id permissions.ID, s permissions.State) permissions.Read {
	d.mu.Lock()
	d.keepPermission(id, s)
	d.mu.Unlock()
	d.permissionsMoved()
	return permissions.Read{ID: id, State: s}
}

func (d *Engine) PermissionsTold() map[permissions.ID]permissions.State {
	d.mu.Lock()
	defer d.mu.Unlock()
	out := map[permissions.ID]permissions.State{}
	for id, s := range d.permissions {
		if id.Reports(s) {
			out[id] = s
		}
	}
	return out
}

func (d *Engine) RememberPermissionsTold(told map[permissions.ID]permissions.State) {
	d.mu.Lock()
	defer d.mu.Unlock()
	for id, s := range told {
		d.keepPermission(id, s)
	}
}

func (d *Engine) permissionsMoved() {
	if d.o.Reading != nil {
		d.o.Reading.Moved()
	}
}

// invariant: asking is the owner's gesture: for Local Network it is the
// datagram sent now, whose first refusal makes macOS ask on this Mac's
// screen. The answer is the read as it stands after it, judged as every
// read is.

func (d *Engine) AskPermission(ctx context.Context, id permissions.ID) (permissions.Read, bool) {
	if id != permissions.LocalNetwork || d.o.LocalNetwork == nil || d.o.OverSSH {
		return permissions.Read{}, false
	}
	d.readLocalNetwork(ctx)
	d.permissionsMoved()
	var read permissions.State
	d.locked(func() { read = d.permissions[permissions.LocalNetwork] })
	if read == "" {
		read = permissions.Unknown
	}
	return permissions.Read{ID: id, State: read}, true
}
