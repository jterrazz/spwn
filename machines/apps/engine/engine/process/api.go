package process

import (
	"context"
	"encoding/json"
	"errors"
	"slices"
	"time"

	"github.com/jterrazz/studio-station/apps/engine/activity"
	"github.com/jterrazz/studio-station/apps/engine/awake"
	"github.com/jterrazz/studio-station/apps/engine/core/call"
	"github.com/jterrazz/studio-station/apps/engine/core/fail"
	"github.com/jterrazz/studio-station/apps/engine/core/machine"
	"github.com/jterrazz/studio-station/apps/engine/engine"
	"github.com/jterrazz/studio-station/apps/engine/permissions"
	"github.com/jterrazz/studio-station/apps/engine/ports"
	"github.com/jterrazz/studio-station/apps/engine/remote/serve"

	enginecalls "github.com/jterrazz/studio-station/apps/engine/engine/calls"
)

func activityOf(d *Engine, in engine.ActivityIn) engine.ActivityOut {
	h := d.History()
	if h == nil {
		return engine.ActivityOut{}
	}
	out := engine.ActivityOut{Since: h.Since()}
	if k, ok := h.Part(in.Machine, activity.Want{Graph: in.Graph, History: in.History}, d.h.Now()); ok {
		out.Kept = &engine.Kept{Last: k.Last, Series: k.Series}
	}
	return out
}

func own[In, Out any](d *Engine, name string, run func(ctx context.Context, d *Engine, in In) (Out, error)) call.Handler {
	return call.Bind(call.Call[*Engine, In, Out]{
		Name: name, Where: call.InEngine, Applies: machine.Anywhere,
		Run: func(ctx context.Context, d *Engine, in In, _ call.Progress) (Out, error) {
			out, err := run(ctx, d, in)
			return out, worded(err)
		},
	}, d)
}

// invariant: an own call that writes this Mac's state for its owner, or
// can make macOS ask him, is served to this Mac alone: the gate refuses a
// request that came from another machine before it runs.
func ownHere[In, Out any](d *Engine, name string, run func(ctx context.Context, d *Engine, in In) (Out, error)) call.Handler {
	return call.Bind(call.Call[*Engine, In, Out]{
		Name: name, Where: call.InEngine, Applies: machine.Anywhere, HereOnly: true,
		Run: func(ctx context.Context, d *Engine, in In, _ call.Progress) (Out, error) {
			out, err := run(ctx, d, in)
			return out, worded(err)
		},
	}, d)
}

// invariant: an engine refusal leaves as the error it is, typed by whether
// the caller named something unknown, its words the engine's.
func worded(err error) error {
	var op *enginecalls.OpError
	if !errors.As(err, &op) {
		return err
	}
	t := fail.Failed
	if op.Refused() {
		t = fail.Refused
	}
	return &fail.Error{Type: t, Code: op.Code, Message: op.Message, Hint: op.Hint}
}

func calls(d *Engine, served []string) []call.Handler {
	out := make([]call.Handler, 0, 12+len(engine.VMVerbs()))
	out = append(out,
		own(d, engine.CallHello, func(_ context.Context, d *Engine, _ struct{}) (engine.Hello, error) {
			h := d.Hello()
			h.Calls = served
			return h, nil
		}),
		own(d, engine.CallVMs, func(_ context.Context, d *Engine, _ struct{}) ([]engine.VMView, error) { return d.VMs(), nil }),
		own(d, engine.CallPorts, func(ctx context.Context, d *Engine, in engine.VMIn) (ports.MacPorts, error) {
			return d.Ports(ctx, in.VM), nil
		}),
		own(d, engine.CallReserve, func(ctx context.Context, d *Engine, in engine.ReserveIn) (ports.SharedPort, error) {
			if in.To != "" && !slices.Contains(in.To.Enum(), string(in.To)) {
				return ports.SharedPort{}, ports.UnknownAudience(string(in.To))
			}
			return d.Reserve(ctx, in.VM, in.GuestPort, in.To)
		}),
		own(d, engine.CallRelease, func(ctx context.Context, d *Engine, in engine.ReserveIn) (ports.Reservation, error) {
			return d.Release(ctx, in.VM, in.GuestPort)
		}),
		own(d, engine.CallGuestExec, func(ctx context.Context, d *Engine, in engine.ExecIn) (engine.ExecOut, error) {
			ran, err := d.GuestExec(ctx, in.VM, in.Line, in.Stdin)
			d.changed(in.VM, in.Call)
			return engine.ExecOut(ran), err
		}),
		own(d, engine.CallStopAll, func(ctx context.Context, d *Engine, _ struct{}) (engine.StopAll, error) { return d.StopAll(ctx), nil }),
		own(d, engine.CallAwakeView, func(_ context.Context, d *Engine, _ struct{}) (awake.View, error) { return d.AwakeView(), nil }),
		own(d, engine.CallKeepAwake, func(_ context.Context, d *Engine, in engine.AwakeIn) (awake.Awoken, error) { return d.Awake(in) }),
		own(d, engine.CallAwakeOff, func(_ context.Context, d *Engine, _ struct{}) (engine.AwakeOff, error) { return d.Sleep(), nil }),
		own(d, engine.CallActivity, func(_ context.Context, d *Engine, in engine.ActivityIn) (engine.ActivityOut, error) {
			return activityOf(d, in), nil
		}),
		own(d, engine.CallKeepSettings, func(_ context.Context, d *Engine, in engine.KeepSettingsIn) (struct{}, error) {
			d.KeepSettings(in.VM, in.Read)
			return struct{}{}, nil
		}),
		own(d, engine.CallLastSettings, func(_ context.Context, d *Engine, in engine.VMIn) (engine.LastSettingsOut, error) {
			read, ok := d.LastSettings(in.VM)
			return engine.LastSettingsOut{Read: read, Kept: ok}, nil
		}),
		own(d, engine.CallRefresh, func(_ context.Context, d *Engine, in engine.PagesIn) (struct{}, error) {
			return struct{}{}, d.Refresh(in.Pages)
		}),
		ownHere(d, engine.CallTellPermission, func(_ context.Context, d *Engine, in engine.PermissionIn) (permissions.Read, error) {
			return d.TellPermission(in.ID, in.State)
		}),
		ownHere(d, engine.CallAskPermission, func(ctx context.Context, d *Engine, in engine.PermissionIn) (engine.PermissionAsked, error) {
			read, asked := d.AskPermission(ctx, in.ID)
			return engine.PermissionAsked{Read: read, Asked: asked, OverSSH: d.o.OverSSH}, nil
		}),
	)
	for _, verb := range engine.VMVerbs() {
		out = append(out, own(d, engine.CallVM(verb), func(ctx context.Context, d *Engine, in engine.VMIn) (*struct{}, error) {
			return nil, d.VM(ctx, verb, in.VM)
		}))
	}
	return out
}

type Serving struct {
	// value: the registry the engine serves to its clients (the menu bar's
	// actions), run on this Mac; nil serves the engine's own calls alone.
	Registry    *call.Registry
	ThisMachine machine.Profile
	Word        func(e *fail.Error) (message, hint string)
	Sleep       func(ctx context.Context, d time.Duration) error
	// value: the Router a call for another machine rides.
	Far call.Router
	// value: where a gesture the engine runs for this Mac is kept.
	Kept call.Keeper
	// value: the act board the phases of a guided call are kept on; nil
	// keeps none.
	Acts serve.Acts
	// value: the VM whose guest socket this server is: its guest's calls
	// (engine.ports, engine.reserve, engine.release)
	// are answered as the engine answers that guest; empty serves this
	// Mac's own.
	Guest string
	// value: where the engine's log is, as the owner reads it: the hint of
	// a call that broke.
	Log string
}

func Server(d *Engine, h Serving) serve.Server {
	// invariant: the engine's server: its own calls first, then the registry's,
	// and the watch of its pages; a call of neither is unknown. A guest's
	// server answers the four calls a guest's socket relays, as that guest,
	// and no other, as the guest's own socket does.
	if h.Guest != "" {
		return guestServer(d, h)
	}
	var served []string
	if h.Registry != nil {
		for _, m := range h.Registry.Metas() {
			served = append(served, m.Name)
		}
	}
	byName := map[string]call.Handler{}
	for _, c := range calls(d, served) {
		byName[c.Meta().Name] = c
	}
	return serve.Server{
		Calls: func(name string) (call.Handler, bool) {
			if c, ok := byName[name]; ok {
				return c, true
			}
			if h.Registry == nil {
				return nil, false
			}
			return h.Registry.Lookup(name)
		},
		Streams: map[string]serve.Feed{engine.CallPage: func(ctx context.Context, raw json.RawMessage, send func(any) error) error {
			var in engine.PageWatchIn
			if len(raw) > 0 {
				if err := json.Unmarshal(raw, &in); err != nil {
					return err
				}
			}
			return worded(d.Stream(ctx, in, send))
		}, engine.CallEvents: func(ctx context.Context, _ json.RawMessage, send func(any) error) error {
			return d.Events(ctx, send)
		}, engine.CallWatch: func(ctx context.Context, raw json.RawMessage, send func(any) error) error {
			var in engine.WatchIn
			if len(raw) > 0 {
				if err := json.Unmarshal(raw, &in); err != nil {
					return err
				}
			}
			return d.Watch(ctx, in.Machines, send)
		}},
		ThisMachine: h.ThisMachine, Word: h.Word, Hint: "station machines", Sleep: h.Sleep, Far: h.Far, Kept: h.Kept, Acts: h.Acts, Log: h.Log,
	}
}

func guestServer(d *Engine, h Serving) serve.Server {
	byName := map[string]call.Handler{}
	for name, op := range map[string]string{engine.CallPorts: "ports", engine.CallReserve: "reserve", engine.CallRelease: "release"} {
		byName[name] = own(d, name, func(ctx context.Context, d *Engine, in engine.ReserveIn) (any, error) {
			return d.guestRequest(ctx, h.Guest, guestMessage{Op: op, Port: in.GuestPort})
		})
	}
	return serve.Server{
		Calls: func(name string) (call.Handler, bool) {
			c, ok := byName[name]
			return c, ok
		},
		ThisMachine: h.ThisMachine, Word: h.Word, Hint: "station ports", Sleep: h.Sleep, Far: h.Far, Log: h.Log,
	}
}
