package process

import (
	"context"
	"errors"
	"net/netip"
	"time"

	model "github.com/jterrazz/studio-station/apps/engine/machines"

	"github.com/jterrazz/studio-station/apps/engine/engine"
	"github.com/jterrazz/studio-station/apps/engine/machines/contract"

	enginecalls "github.com/jterrazz/studio-station/apps/engine/engine/calls"
)

type Guests interface {
	// invariant: what the engine needs of its one connection per VM: a command
	// inside the VM, the session of its guest, a port forwarded to it, and
	// the connection's end.
	//
	// invariant: on is the network the VM's run was given. locked says this
	// very dial, by station's key, read the marker of the VM's lockdown; a
	// dial of a run on the Mac's network runs no lockdown, and one that
	// meets the guest without it is a contract.LockdownError, Unlocked.
	Dial(ctx context.Context, vm string, at netip.AddrPort, on model.Network) (g Guest, locked bool, err error)
}

type Guest interface {
	Exec(ctx context.Context, line, stdin string) (engine.GuestRan, error)
	// invariant: what the engine writes to the session is the command's
	// input, what it reads its output; the output ends with the command, the
	// connection or ctx.
	Attach(ctx context.Context, line string) (Session, error)
	Forward(ctx context.Context, ip string, port int) (Stream, error)
	Close() error
	Done() <-chan struct{}
}

func (d *Engine) GuestExec(ctx context.Context, vm, line, stdin string) (engine.GuestRan, error) {
	// invariant: a command inside a VM always rides the engine's own connection
	// to it; with none up, it is refused as absent, never run another way.
	v, err := d.find(vm)
	if err != nil {
		return engine.GuestRan{}, err
	}
	client, state := d.dialed(ctx, v)
	if client == nil {
		return engine.GuestRan{}, d.unconnected(ctx, vm, state)
	}
	return pastMost(vm)(client.Exec(ctx, line, stdin))
}

// invariant: a VM with no connection is said stopped, or its guest absent,
// only once its hypervisor answered for it: one that does not answer leaves
// the engine's state for that VM a memory, so the refusal says the VM was
// not read, in the hypervisor's words and with its install, never to start
// a VM that may be running.
func (d *Engine) unconnected(ctx context.Context, vm, state string) error {
	if _, err := d.m.EngineRunning(ctx, vm); err != nil {
		hint := "station machines"
		var silent *model.NoEngineError
		if errors.As(err, &silent) && silent.Package != "" {
			hint = "station apps install " + silent.Package
		}
		return fault(enginecalls.GuestAbsent, vm+" was not read: "+err.Error(), hint)
	}
	if state == engine.StateStopped {
		return fault(enginecalls.VMStopped, vm+" is stopped", "station machines start "+vm)
	}
	return fault(enginecalls.GuestAbsent, vm+"'s guest is not connected", "station machines start "+vm)
}

// invariant: a command ended because its output passed the most a result
// keeps is the engine's coded failure, its VM named; the output it printed
// up to the most is still answered.
func pastMost(vm string) func(engine.GuestRan, error) (engine.GuestRan, error) {
	return func(ran engine.GuestRan, err error) (engine.GuestRan, error) {
		var over *contract.OutputTooLargeError
		if errors.As(err, &over) {
			return ran, fault(enginecalls.GuestOutputTooLarge, over.Error(), "station machines "+vm)
		}
		return ran, err
	}
}

func (d *Engine) GuestAttach(ctx context.Context, vm, line string) (Session, error) {
	// invariant: a command attached inside a VM rides the engine's own
	// connection to it, as GuestExec does; it ends with its command, the
	// connection or ctx, and the ctx's end stops the command first.
	v, err := d.find(vm)
	if err != nil {
		return nil, err
	}
	client, state := d.dialed(ctx, v)
	if client == nil {
		return nil, d.unconnected(ctx, vm, state)
	}
	return client.Attach(ctx, line)
}

const guestWait = 10 * time.Second

func (d *Engine) dialed(ctx context.Context, v *vmState) (client Guest, state string) {
	// invariant: a call that lands while the guest is being dialed waits for
	// that dial, within guestWait of the engine's clock, rather than being
	// refused as absent.
	d.mu.Lock()
	client, state, up := v.client, v.state, v.up
	var dialing <-chan struct{}
	if v.greeting {
		dialing = v.greeted
	}
	d.mu.Unlock()
	if client != nil || up == nil {
		return client, state
	}
	_ = d.h.AwaitWhile(ctx, up, dialing, guestWait)
	d.mu.Lock()
	defer d.mu.Unlock()
	return v.client, v.state
}
