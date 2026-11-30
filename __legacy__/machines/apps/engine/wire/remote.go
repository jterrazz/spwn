package wire

import (
	"context"
	"encoding/json"
	"errors"
	"github.com/jterrazz/studio-station/apps/engine/engine"
	enginecalls "github.com/jterrazz/studio-station/apps/engine/engine/calls"
	"github.com/jterrazz/studio-station/apps/engine/engine/process"
	"io"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/jterrazz/studio-station/apps/engine/core/goes"
	"github.com/jterrazz/studio-station/apps/engine/core/secret"

	"github.com/jterrazz/studio-station/apps/engine/ports"

	"github.com/spf13/cobra"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/core/call"
	"github.com/jterrazz/studio-station/apps/engine/core/fail"
	coremachine "github.com/jterrazz/studio-station/apps/engine/core/machine"

	model "github.com/jterrazz/studio-station/apps/engine/machines"
	machinescalls "github.com/jterrazz/studio-station/apps/engine/machines/calls"
	"github.com/jterrazz/studio-station/apps/engine/overview"
	overviewcalls "github.com/jterrazz/studio-station/apps/engine/overview/calls"
	"github.com/jterrazz/studio-station/apps/engine/platform/local"
	portscalls "github.com/jterrazz/studio-station/apps/engine/ports/calls"
	"github.com/jterrazz/studio-station/apps/engine/remote"
	"github.com/jterrazz/studio-station/apps/engine/remote/adapter/sshstdio"
	"github.com/jterrazz/studio-station/apps/engine/remote/adapter/unix"
	"github.com/jterrazz/studio-station/apps/engine/remote/contract"
	"github.com/jterrazz/studio-station/apps/engine/remote/each"
	"github.com/jterrazz/studio-station/apps/engine/remote/serve"
	engineattach "github.com/jterrazz/studio-station/apps/engine/surface/cli/engine/attach"
	"github.com/jterrazz/studio-station/apps/engine/surface/cli/kit"
)

// value: the Router of this run, set once it is built, for what reaches
// another machine from inside a call (the fleet's fan-out, a release there).
type late struct {
	router *remote.Router
	// value: this run's engine, when it is one: a sign-in attaches inside a VM through it.
	engine *process.Engine
}

func (m machine) router(env kit.Env) *remote.Router {
	var macs contract.EndpointDialer
	if spawn, ok := m.sys.Run.(local.Spawner); ok {
		macs = sshstdio.New(spawn, Version())
	}
	if m.world != nil {
		macs = m.world.macs()
	}
	r := remote.NewRouter(m.registry(env), m.profile, remote.Reach{
		Macs:    macs,
		Engine:  unix.New(guestRelay{m.macEngine()}, func() contract.Hello { return m.far.router.Served() }, m.imageOf, func(name string, in json.RawMessage) []string { return m.far.router.Asks(name, in) }),
		Locate:  m.locate,
		Holder:  m.holder,
		Holds:   m.holdsOrHeld,
		Lists:   m.lists,
		Version: Version(),
		Label:   m.label,
		Unborn:  m.unborn,
		Stopped: m.stopped,
		Kept:    m.kept(),
	})
	if m.profile.Kind == coremachine.Computer {
		r.WithEngine(m.bookWriter(), devicesWrites()...)
	}
	m.far.router = r
	return r
}

// invariant: a VM whose create still runs answers its Overview from its
// Mac's record, one update for each step of its create, the birth
// machines.list gives; any other call waits for its guest.
func (m machine) unborn(ctx context.Context, vm, name string) (<-chan any, bool) {
	if name != overviewcalls.Read.Name {
		return nil, false
	}
	births, ok := m.machines(false).Births(m.world.watchContext(ctx), vm)
	if !ok {
		return nil, false
	}
	out := make(chan any)
	go func() {
		defer close(out)
		for birth := range births {
			select {
			case out <- overviewcalls.ReadOut{Creating: &birth}:
			case <-ctx.Done():
				return
			}
		}
	}()
	return out, true
}

// invariant: a VM of this Mac that its engine holds stopped answers its
// Overview from its Mac's record, its head saying it is stopped; any
// other call goes to its guest, which refuses it.
func (m machine) stopped(ctx context.Context, vm, name string, in json.RawMessage) (any, bool) {
	var read overviewcalls.ReadIn
	if name != overviewcalls.Read.Name || len(in) > 0 && json.Unmarshal(in, &read) != nil {
		return nil, false
	}
	live, err := m.macEngine().VMs(ctx)
	if err != nil || live[vm].State != engine.StateStopped {
		return nil, false
	}
	found, err := m.machines(false).Lookup(ctx, vm)
	if err != nil {
		return nil, false
	}
	return overviewcalls.ReadOut{Summary: overview.Stopped(vm, found.Lifetime.Kind())}, true
}

func (m machine) label(mac string) string {
	if short, ok := strings.CutPrefix(mac, m.sys.Env.User()+"-"); ok && short != "" {
		return short
	}
	return mac
}

// invariant: a bare name is a Mac when this Mac holds its host record, a VM
// of this Mac when it holds its VM record; any other name is unknown here.
func (m machine) locate(name string) (coremachine.Ref, bool) {
	found, err := m.machines(false).Lookup(context.Background(), name)
	switch {
	case err != nil:
		return coremachine.Ref{Name: name}, false
	case found.Kind != catalog.Mac:
		return coremachine.Ref{Name: found.Name, On: m.profile.Ref.Name}, true
	}
	return coremachine.Ref{Name: found.Name}, true
}

// invariant: a VM of another Mac is found in that Mac's own list, asked of
// every other Mac at once; the one Mac that holds it, answering or silent
// and holding it at its last answer, is its holder, and a name more than one
// holds is refused naming each, never guessed. A name none of them holds is
// unknown, and while a Mac is silent the VM may be its own, so that silence
// is the answer.
func (m machine) holder(ctx context.Context, vm string) (string, error) {
	others := m.machines(false).OtherMacs()
	got := each.All(ctx, others, func(ctx context.Context, mac string) (bool, error) { return m.holds(ctx, mac, vm) })
	var holders, silent []string
	for _, mac := range others {
		switch {
		case got[mac].Err == nil && got[mac].Value:
			holders = append(holders, mac)
		case got[mac].Err != nil && m.machines(false).Remembers(mac, vm):
			holders, silent = append(holders, mac), append(silent, mac)
		}
	}
	switch {
	case len(holders) == 1:
		return holders[0], nil
	case len(holders) > 1:
		return "", call.Ambiguous(vm, holders, silent)
	}
	for _, mac := range others {
		if err := got[mac].Err; err != nil {
			return "", err
		}
	}
	return "", &model.UnknownMachineError{Name: vm}
}

// value: whether that other Mac's own list holds a VM of that name.
func (m machine) holds(ctx context.Context, mac, vm string) (bool, error) {
	out, err := call.Read(ctx, m.far.router, coremachine.Ref{Name: mac}, machinescalls.List, machinescalls.ListIn{ThisMac: true}, nil)
	if err != nil {
		return false, err
	}
	for _, h := range out.All.Macs {
		if slices.ContainsFunc(h.VMs, func(v model.VM) bool { return v.Name == vm }) {
			return true, nil
		}
	}
	return false, nil
}

// invariant: a full address of a silent Mac is checked against what that
// Mac held at its last answer, as a bare name is: a VM it listed then is
// held, and one it never listed cannot be told, which is that Mac's silence.
func (m machine) holdsOrHeld(ctx context.Context, mac, vm string) (bool, error) {
	held, err := m.holds(ctx, mac, vm)
	if err != nil && m.machines(false).Remembers(mac, vm) {
		return true, nil
	}
	return held, err
}

// invariant: a name is a VM of another Mac, by this Mac's records, only
// when they read, hold nothing of this Mac's by that name (no VM, no Mac,
// whole or short) and remember it among that Mac's VMs. Records that do not
// read list none.
func (m machine) lists(mac, vm string) bool {
	var unknown *model.UnknownMachineError
	_, err := m.machines(false).Lookup(context.Background(), vm)
	return errors.As(err, &unknown) && m.machines(false).Remembers(mac, vm)
}

// value: the Mac that runs a VM: this Mac for one it holds the record of,
// else the other Mac whose list names it; ok false for a Mac's name or a
// name no Mac holds.
func (m machine) resolved(ctx context.Context, at coremachine.Ref) (call.Target, error) {
	// value: the Router's resolution of an address a call's input carries,
	// the one `--on` takes, checked as `use` checks one: a VM of another
	// Mac is taken only once that Mac holds it, since these calls answer
	// for it without asking that Mac. A machine with no Router knows
	// itself alone.
	if m.far.router == nil {
		return call.Resolver{This: m.profile.Ref, Kind: m.profile.Kind}.Resolve(ctx, at)
	}
	t, err := m.far.router.Check(ctx, at)
	var unknown *model.UnknownMachineError
	if errors.As(err, &unknown) {
		// value: a name no Mac holds, in the resolution's own code.
		return call.Target{}, call.NoMachine(unknown.Name)
	}
	return t, err
}

func (m machine) macOf(ctx context.Context, name string) (string, bool) {
	return m.macAt(ctx, coremachine.Ref{Name: name})
}

func (m machine) macAt(ctx context.Context, at coremachine.Ref) (string, bool) {
	// value: the same, for an address: `<vm>.<computer>` is that computer's.
	if m.far.router == nil {
		ref, known := m.locate(at.Name)
		return ref.On, known && ref.On != "" && (at.On == "" || at.On == ref.On)
	}
	t, err := m.far.router.Resolve(ctx, at)
	return t.Computer(), err == nil && t.VM() != ""
}

// value: the image a VM of this Mac was made from, as its record keeps it;
// empty for a name this Mac keeps no VM record of.
func (m machine) imageOf(vm string) string {
	records, err := m.machines(false).Records()
	if err != nil {
		return ""
	}
	for _, r := range records {
		if r.Name == vm {
			return r.Image
		}
	}
	return ""
}

type guestRelay struct{ d macEngine }

func (g guestRelay) GuestExec(ctx context.Context, vm, name, line, stdin string) (stdout string, code int, err error) {
	out, err := g.d.GuestCall(ctx, vm, name, line, stdin)
	return out.Stdout, out.Code, err
}

func (m machine) askAllMachines(ctx context.Context, macs []string, answered func(string, model.MacView)) {
	r := m.far.router
	for got := range each.Do(ctx, macs, func(ctx context.Context, mac string) (model.MacView, error) {
		hello, err := r.Hello(ctx, mac)
		if err != nil {
			return model.MacView{}, err
		}
		out, err := call.Read(ctx, r, coremachine.Ref{Name: mac}, machinescalls.List, machinescalls.ListIn{ThisMac: true}, nil)
		if otherRelease(err) {
			return model.MacView{Name: mac, StationVersion: hello.Version, Reachable: true, OtherRelease: true}, nil
		}
		if err != nil || len(out.All.Macs) == 0 {
			return model.MacView{}, orNone(err)
		}
		view := out.All.Macs[0]
		view.StationVersion = hello.Version
		return view, nil
	}) {
		if got.Err == nil {
			answered(got.Mac, got.Value)
		}
	}
}

// value: a Mac on another release answers its version alone: its row says
// which side to update, and its VMs are the ones remembered.
func otherRelease(err error) bool {
	var e *fail.Error
	return errors.As(err, &e) && (e.Code == call.CallerTooOld || e.Code == call.FarTooOld && e.Detail["call"] == "")
}

func (m machine) askPorts(ctx context.Context, macs []string) map[string]ports.MacPorts {
	r := m.far.router
	answers := map[string]ports.MacPorts{}
	for mac, got := range each.All(ctx, macs, func(ctx context.Context, mac string) (ports.MacPorts, error) {
		out, err := call.Invoke(ctx, r, coremachine.Ref{Name: mac}, portscalls.List, portscalls.ListIn{}, nil)
		if err != nil || len(out.AllMachines.Macs) == 0 {
			return ports.MacPorts{}, orNone(err)
		}
		return out.AllMachines.Macs[0], nil
	}) {
		if got.Err == nil {
			answers[mac] = got.Value
		}
	}
	return answers
}

func (m machine) releaseOn(ctx context.Context, mac string, t ports.Target) (ports.Reservation, error) {
	in := portscalls.StopSharingIn{VM: t.VM, Port: strconv.Itoa(t.Port)}
	out, err := call.Invoke(ctx, m.far.router, coremachine.Ref{Name: mac}, portscalls.StopSharing, in, nil)
	return out.Reservation, err
}

// value: a declaration kept by another Mac, asked of that Mac.
type farPorts struct{ m machine }

func (f farPorts) Declare(ctx context.Context, mac string, in portscalls.DeclareIn) (portscalls.DeclareOut, error) {
	return call.Invoke(ctx, f.m.far.router, coremachine.Ref{Name: mac}, portscalls.Declare, in, nil)
}

func (f farPorts) Undeclare(ctx context.Context, mac string, in portscalls.UndeclareIn) (portscalls.UndeclareOut, error) {
	return call.Invoke(ctx, f.m.far.router, coremachine.Ref{Name: mac}, portscalls.Undeclare, in, nil)
}

func orNone(err error) error {
	if err != nil {
		return err
	}
	return fail.New(fail.Unreachable, call.Unreachable, "", nil)
}

// value: the Router a call reaches another machine through: this run's,
// once it is built.
type farRouter struct{ m machine }

func (f farRouter) Invoke(ctx context.Context, target coremachine.Ref, name string, in, out any, p call.Progress) error {
	if f.m.far == nil || f.m.far.router == nil {
		return orNone(nil)
	}
	return f.m.far.router.Invoke(ctx, target, name, in, out, p)
}

func (f farRouter) Watch(ctx context.Context, target coremachine.Ref, name string, in any, p call.Progress) (<-chan call.Update[any], error) {
	if f.m.far == nil || f.m.far.router == nil {
		return nil, orNone(nil)
	}
	return f.m.far.router.Watch(ctx, target, name, in, p)
}

// invariant: a server runs each frame through this run's Router: a call
// for this machine here, one for its VM over its engine's connection. A
// door onto the engine socket also sends a frame for another Mac, or for
// a VM of another Mac, through that Router, as the socket's Far does.
type served struct {
	r    *remote.Router
	door door
}

// value: a door onto the engine socket: the frames that name another Mac
// or its VM, which ride the Router, and whether This Mac's engine answers
// them; a zero door runs every frame by the Router's own serving rule.
type door struct {
	far func(coremachine.Ref) bool
	up  func() bool
	// value: the act board a guided call run at this door is kept on, as
	// the engine socket keeps it; nil off a world's Mac.
	acts serve.Acts
	// value: the door serves another machine's frames (engine attach, the
	// end of ssh): each frame it reads is marked far.
	attached bool
}

func (s served) Guide(target coremachine.Ref, name string) (call.Meta, serve.Acts) {
	if s.door.acts == nil || s.r == nil || (s.door.far != nil && s.door.far(target)) {
		return call.Meta{}, nil
	}
	return s.r.Guide(target, name), s.door.acts
}

// invariant: a far frame is answered by the engine's socket, so with This
// Mac's engine not running it is refused as an absent socket refuses it.
func (d door) rides(target coremachine.Ref) (bool, error) {
	if d.far == nil || !d.far(target) {
		return false, nil
	}
	if !d.up() {
		return true, &enginecalls.DownError{}
	}
	return true, nil
}

func (s served) Hello() contract.Hello { return s.r.Served() }

func (s served) Invoke(ctx context.Context, target coremachine.Ref, name string, in json.RawMessage, p call.Progress) (any, error) {
	far, err := s.door.rides(target)
	if err != nil {
		return nil, err
	}
	if far {
		var out json.RawMessage
		if err := s.r.Invoke(ctx, target, name, in, &out, p); err != nil {
			return nil, err
		}
		return out, nil
	}
	return s.r.Serve(ctx, target, name, in, p)
}

func (s served) Watch(ctx context.Context, target coremachine.Ref, name string, in json.RawMessage, p call.Progress) (<-chan call.Update[any], error) {
	far, err := s.door.rides(target)
	if err != nil {
		return nil, err
	}
	if far {
		return s.r.Watch(ctx, target, name, in, p)
	}
	return s.r.ServeWatch(ctx, target, name, in, p)
}

// invariant: a stream process, guest serve --stdio or engine attach, says
// a break its calls recover in its machine's engine log, stamped as the
// engine stamps its own: the side that runs it keeps none of its stderr
// (unix.Engine.GuestExec returns none; sshstdio reads it only once the
// stream died). A world's run keeps the world's sink, set as it opened.
func (m machine) streamBreaks() func(line string) {
	if m.world != nil {
		return nil
	}
	at := engine.LogPath(m.paths.State)
	return func(line string) {
		_ = m.sys.FS.MkdirAll(filepath.Dir(at), 0o755)
		_ = m.sys.FS.Append(at, []byte(m.sys.Clock.Now().UTC().Format(time.RFC3339)+" engine: "+line+"\n"), 0o644)
	}
}

func serveFrames(env kit.Env, d door, breaks func(line string)) func(ctx context.Context, in io.Reader, out io.Writer) error {
	return func(ctx context.Context, in io.Reader, out io.Writer) error {
		if breaks != nil {
			goes.Set(goes.Options{Log: breaks, Redact: secret.Kept})
		}
		if d.attached {
			ctx = call.WithFar(ctx)
		}
		r, _ := env.Calls.(*remote.Router)
		return serve.Stream(ctx, in, out, served{r: r, door: d}, func(err error) *fail.Error { return kit.Translate(err, "") })
	}
}

// invariant: a world run on a Mac is the window's door onto its engine
// socket, so a frame there for another Mac, or for a VM of another Mac, is
// answered by that machine as the socket answers it, while the world says
// This Mac's engine runs; any other run's stdio door answers for its own
// machine and its VMs alone.
func (m machine) socketDoor() door {
	if m.world == nil || m.kind != catalog.Mac {
		return door{}
	}
	return door{far: func(t coremachine.Ref) bool {
		return m.far.router != nil && !m.far.router.Serves(t)
	}, up: m.world.runs, acts: m.doorBoard()}
}

func engineCommand(env kit.Env, m machine) *cobra.Command {
	return engineNoun(env, m, engineRunCommand(env, m), engineattach.Command(engineattach.Deps{Serve: serveFrames(env, door{attached: true}, m.streamBreaks())}, env))
}

// value: a run that serves frames on its stdout: nothing else of it may write there.
func serving(args []string) bool {
	return len(args) >= 2 && (args[0] == "engine" && args[1] == "attach" || args[0] == "guest" && args[1] == "serve")
}
