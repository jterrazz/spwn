package process

import (
	"context"
	"maps"

	"github.com/jterrazz/studio-station/apps/engine/permissions"
)

// invariant: the engine never reads its Mac's Local Network permission at
// its start, since the read is a datagram and macOS asks the owner at the
// first one it refuses. It reads on two occasions only: the owner's ask
// (AskPermission), and a dial to one of its own VMs that macOS refused with
// no route (blockedBy), which macOS has already answered. Until one of
// them the row is not read, never approved. A start inside an ssh session
// is read from the session alone, with no datagram: cannot-ask-here.

func (d *Engine) readSession() {
	if d.o.LocalNetwork == nil || !d.o.OverSSH {
		return
	}
	d.mu.Lock()
	d.keepPermission(permissions.LocalNetwork, permissions.CannotAskHere)
	d.localNetworkAt = d.h.Now()
	d.mu.Unlock()
}

// invariant: one read is bounded to a second, and one that does not end in
// time reads as one that cannot tell. How a refusal's age is judged is the
// permissions family's (permissions.Settled).
func (d *Engine) readLocalNetwork(ctx context.Context) {
	if d.o.LocalNetwork == nil || d.o.OverSSH {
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

// invariant: a read macOS has already answered is read again when the
// family says it is due (permissions.Due): only checking and refused are,
// and both exist only after a first read.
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

// invariant: the one path that writes a state the engine did not read
// itself. It takes only what the table says an app may tell
// (permissions.ID.Reports): a permission the window or the menu bar holds,
// in a state macOS answers. A permission whose truth is the engine's own
// read is never written here, so no caller can tell it approved. What is
// told is kept in memory alone.

func (d *Engine) TellPermission(id permissions.ID, s permissions.State) (permissions.Read, error) {
	if !id.Reports(s) {
		return permissions.Read{}, permissions.Refusal(permissions.NotReported, id, permissions.WhyNotReported(id, s))
	}
	d.mu.Lock()
	d.keepPermission(id, s)
	d.mu.Unlock()
	d.permissionsMoved()
	return permissions.Read{ID: id, State: s}, nil
}

func (d *Engine) PermissionsKept() map[permissions.ID]permissions.State {
	d.mu.Lock()
	defer d.mu.Unlock()
	return maps.Clone(d.permissions)
}

func (d *Engine) RememberPermissions(kept map[permissions.ID]permissions.State) {
	d.mu.Lock()
	defer d.mu.Unlock()
	for id, s := range kept {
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
