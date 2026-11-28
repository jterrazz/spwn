package remote

import (
	"context"
	"encoding/json"
	"errors"
	"sync"

	"github.com/jterrazz/studio-station/apps/engine/core/call"
	"github.com/jterrazz/studio-station/apps/engine/core/fail"
	"github.com/jterrazz/studio-station/apps/engine/core/machine"
	"github.com/jterrazz/studio-station/apps/engine/remote/api"
	"github.com/jterrazz/studio-station/apps/engine/remote/contract"
	"github.com/jterrazz/studio-station/apps/engine/remote/serve"
)

type Reach struct {
	// value: another Mac, reached through its engine (sshstdio).
	Macs contract.EndpointDialer
	// value: this Mac's engine, which relays a call to one of its VMs (unix).
	Engine contract.EndpointDialer
	// value: where a bare name runs, from this Mac's own records: its On set
	// when it is a VM of this Mac; known false when no record names it.
	Locate func(name string) (ref machine.Ref, known bool)
	// value: the other Mac that holds a VM this Mac has no record of.
	Holder func(ctx context.Context, vm string) (mac string, err error)
	// value: the version Hello answers with.
	Version string
	// value: a Mac's name as the owner reads it (mac-mini); nil keeps it whole.
	Label func(mac string) string
	// value: the answers to a watch of one of this Mac's VMs that has no
	// guest to ask yet, its create still running, one for each step the
	// create reaches, closed when the create ends; false sends the watch
	// to its guest.
	Unborn func(ctx context.Context, vm, call string) (<-chan any, bool)
	// value: the answer a call of one of this Mac's VMs that is stopped
	// takes from this Mac's own record, its guest never asked; false sends
	// the call to its guest, which refuses it as stopped.
	Stopped func(ctx context.Context, vm, call string, in json.RawMessage) (any, bool)
	// value: where this Mac keeps a gesture it was the last to run or
	// hand on, handed the machine it ran on; nil keeps none.
	Kept call.Keeper
}

type Router struct {
	registry *call.Registry
	thisMac  machine.Profile
	reach    Reach
	// value: this Mac's engine, where the in-engine calls of this machine
	// it names run, whether a surface of this process or a frame it serves
	// asks them; nil runs every call of this machine in this process.
	engine  call.Router
	engined map[string]bool

	mu   sync.Mutex
	open map[string]*link
}

type link struct {
	// invariant: one connection to a Mac, shared by every call while it
	// lives: the callers that wait on one dial share its answer, a failed dial
	// is never kept, and a connection that broke or lacks a call is retired,
	// closed once the calls still riding it end.
	done    chan struct{}
	ep      contract.Endpoint
	err     error
	users   int
	retired bool
}

func NewRouter(registry *call.Registry, thisMac machine.Profile, reach Reach) *Router {
	return &Router{registry: registry, thisMac: thisMac, reach: reach, open: map[string]*link{}}
}

func (r *Router) WithEngine(engine call.Router, calls ...string) *Router {
	// value: the router with this Mac's engine as its third row, for the
	// in-engine calls named.
	r.engine, r.engined = engine, map[string]bool{}
	for _, name := range calls {
		r.engined[name] = true
	}
	return r
}

func (r *Router) Invoke(ctx context.Context, target machine.Ref, name string, in, out any, p call.Progress) error {
	t, err := r.resolve(ctx, target)
	if err != nil {
		return err
	}
	if refused := r.author(ctx, name); refused != nil {
		return refused
	}
	if r.local(t) && r.inEngine(name) {
		return r.engine.Invoke(ctx, target, name, in, out, p)
	}
	if r.local(t) {
		ctx = call.Recording(ctx)
		v, ran := r.registry.Run(ctx, r.thisMac, name, in, p)
		r.keep(ctx, r.thisMac.Ref, name, in, v, ran)
		call.Set(out, v)
		return ran
	}
	raw, err := json.Marshal(in)
	if err != nil {
		return err
	}
	if v, ok := r.stopped(ctx, t, name, raw); ok {
		call.Set(out, v)
		return nil
	}
	l, version, err := r.endpoint(ctx, t, name, raw)
	if err != nil {
		return r.named(t, err)
	}
	defer r.release(l)
	answer, err := l.ep.Invoke(ctx, t, name, raw, p)
	if t.On == r.thisMac.Ref.Name {
		r.keep(ctx, t, name, raw, answer, err)
	}
	if err != nil {
		r.broke(t.Mac(), l, err)
		return r.named(t, r.labeled(t.Mac(), err))
	}
	return r.decoded(t, name, version, answer, out)
}

// invariant: an answer this station cannot read is another release's
// document only when the far side said another version than this one's:
// its call's shape may have moved, and the repair is a rebuild. From the
// same version it is a failure of the answer itself (cut short, mangled),
// said as bad output, never hidden behind a rebuild.
func (r *Router) decoded(t machine.Ref, name, version string, answer json.RawMessage, out any) error {
	decoded := call.Decode(answer, out)
	if decoded == nil {
		return nil
	}
	e := fail.New(fail.Failed, call.BadOutput, name, map[string]string{"out": name})
	if version != r.reach.Version {
		e = fail.New(fail.FarTooOld, call.FarTooOld, t.Name, map[string]string{"document": name, "version": version})
	}
	e.Cause = decoded
	return e
}

func (r *Router) Watch(ctx context.Context, target machine.Ref, name string, in any, p call.Progress) (<-chan call.Update[any], error) {
	t, err := r.resolve(ctx, target)
	if err != nil {
		return nil, err
	}
	if r.local(t) && r.inEngine(name) {
		return r.engine.Watch(ctx, target, name, in, p)
	}
	if r.local(t) {
		return r.registry.Stream(ctx, r.thisMac, name, in, p)
	}
	raw, err := json.Marshal(in)
	if err != nil {
		return nil, err
	}
	guest := func() (<-chan call.Update[any], error) {
		l, _, err := r.endpoint(ctx, t, name, raw)
		if err != nil {
			return nil, r.named(t, err)
		}
		updates, err := l.ep.Watch(ctx, t, name, raw, p)
		if err != nil {
			r.broke(t.Mac(), l, err)
			r.release(l)
			return nil, err
		}
		return wire(ctx, updates, func() { r.release(l) }), nil
	}
	if born, ok := r.unborn(ctx, t, name, guest); ok {
		return born, nil
	}
	if v, ok := r.stopped(ctx, t, name, raw); ok {
		return once(v), nil
	}
	return guest()
}

func wire(ctx context.Context, updates <-chan call.Update[json.RawMessage], ended func()) <-chan call.Update[any] {
	out := make(chan call.Update[any])
	go func() {
		defer close(out)
		defer ended()
		for u := range updates {
			next := call.Update[any]{Err: u.Err}
			if u.Err == nil {
				next.Value = u.Value
			}
			select {
			case out <- next:
			case <-ctx.Done():
				return
			}
		}
	}()
	return out
}

// invariant: the Router's rows, in order: no target or this machine runs in
// this process, a call that needs the engine's state in this Mac's engine
// when it has one; a VM of this Mac rides this Mac's engine; any other machine
// rides the engine of the Mac it is on, which resolves it the same way; a
// name no record here holds is asked of the other Macs, never dialed; an
// address whose VM half is a computer is refused.
func (r *Router) resolve(ctx context.Context, target machine.Ref) (machine.Ref, error) {
	if err := r.notVM(target); err != nil {
		return machine.Ref{}, err
	}
	if target == (machine.Ref{}) || target == r.thisMac.Ref || target.On == "" && target.Name == r.thisMac.Ref.Name {
		return machine.Ref{}, nil
	}
	if target.On != "" || r.reach.Locate == nil {
		return target, nil
	}
	t, known := r.reach.Locate(target.Name)
	if known || r.reach.Holder == nil {
		return t, nil
	}
	mac, err := r.reach.Holder(ctx, target.Name)
	if err != nil {
		return machine.Ref{}, err
	}
	return machine.Ref{Name: target.Name, On: mac}, nil
}

func (r *Router) local(t machine.Ref) bool { return t == (machine.Ref{}) }

// invariant: an address is `<vm>.<computer>`: its VM half naming This Mac or
// a Mac this Mac's records hold is no VM, whichever computer it is put on.
func (r *Router) notVM(target machine.Ref) error {
	if target.On == "" {
		return nil
	}
	if target.Name == r.thisMac.Ref.Name && r.thisMac.Kind == machine.Computer {
		return call.NotVMOf(target.Name, target.On)
	}
	if r.reach.Locate == nil {
		return nil
	}
	if t, known := r.reach.Locate(target.Name); known && t.On == "" {
		return call.NotVMOf(target.Name, target.On)
	}
	return nil
}

// invariant: a gesture is kept once, by the Router of the Mac that holds
// its machine, where it runs the call or hands it to one of its VMs; a
// Router that hands it to this Mac's engine or to another Mac keeps
// nothing, and a Router inside a VM keeps nothing at all.
func (r *Router) keep(ctx context.Context, target machine.Ref, name string, in, out any, err error) {
	if h, ok := r.registry.Lookup(name); ok {
		r.reach.Kept.Keep(ctx, r.thisMac, target, h.Meta(), in, out, err)
	}
}

func (r *Router) author(ctx context.Context, name string) error {
	if h, ok := r.registry.Lookup(name); !ok || h.Meta().Journal == nil {
		return nil
	}
	return call.Author(ctx, name)
}

func (r *Router) inEngine(name string) bool {
	if r.engine == nil || !r.engined[name] {
		return false
	}
	h, ok := r.registry.Lookup(name)
	return ok && h.Meta().Where == call.InEngine
}

func (r *Router) endpoint(ctx context.Context, t machine.Ref, name string, in json.RawMessage) (*link, string, error) {
	// invariant: a call the far Hello lacks, an ability its input asks that
	// the far Hello does not list, or a far station on another release, is
	// asked again of a fresh connection, so a Mac upgraded since its
	// connection was opened serves it; another release, and a call or
	// ability the fresh Hello still lacks, is refused before any call is sent.
	// The link comes with the version its Hello said.
	asks := r.registry.Asks(name, in)
	l, hello, fresh, err := r.connect(ctx, t)
	if err == nil && !fresh && (hello.Lacks(name, asks) != "" || api.SkewOf(r.reach.Version, hello.Version) != api.Speaks) {
		r.drop(t.Mac(), l)
		r.release(l)
		l, hello, _, err = r.connect(ctx, t)
	}
	if err != nil {
		return nil, "", err
	}
	detail := map[string]string{"version": hello.Version}
	if r.reach.Label != nil {
		detail["label"] = r.reach.Label(t.Mac())
	}
	switch api.SkewOf(r.reach.Version, hello.Version) {
	case api.FarBehind:
		r.release(l)
		return nil, "", fail.New(fail.FarTooOld, call.FarTooOld, t.Mac(), detail)
	case api.HereBehind:
		r.release(l)
		return nil, "", fail.New(fail.Refused, call.CallerTooOld, t.Mac(), detail)
	case api.Speaks:
	}
	if lacked := hello.Lacks(name, asks); lacked != "" {
		r.release(l)
		detail["call"] = lacked
		return nil, "", fail.New(fail.FarTooOld, call.FarTooOld, t.Mac(), detail)
	}
	return l, hello.Version, nil
}

func (r *Router) connect(ctx context.Context, t machine.Ref) (l *link, hello contract.Hello, fresh bool, err error) {
	// invariant: a link it returns is held by the caller until release.
	dialer, mac := r.reach.Macs, t.Mac()
	if t.On != "" && t.On == r.thisMac.Ref.Name {
		dialer = r.reach.Engine
	}
	if dialer == nil {
		return nil, contract.Hello{}, false, fail.New(fail.Unreachable, call.Unreachable, mac, nil)
	}
	r.mu.Lock()
	l, kept := r.open[mac]
	if !kept {
		l = &link{done: make(chan struct{})}
		r.open[mac] = l
	}
	l.users++
	r.mu.Unlock()
	if !kept {
		l.ep, l.err = dialer.Dial(ctx, mac)
		if l.err != nil {
			r.drop(mac, l)
		}
		close(l.done)
	}
	select {
	case <-l.done:
	case <-ctx.Done():
		r.release(l)
		return nil, contract.Hello{}, false, ctx.Err()
	}
	if l.err != nil {
		r.release(l)
		return nil, contract.Hello{}, false, r.labeled(mac, l.err)
	}
	hello, err = l.ep.Hello(ctx)
	if err != nil {
		r.broke(mac, l, err)
		r.release(l)
		return nil, contract.Hello{}, false, r.labeled(mac, err)
	}
	return l, hello, !kept, nil
}

func (r *Router) broke(mac string, l *link, err error) {
	// invariant: only the connection's own end retires it: a far side that
	// answers that one of its VMs is unreachable keeps its connection.
	var e *fail.Error
	if errors.As(err, &e) && (e.Type == fail.Unreachable || e.Code == call.NoStation) && e.Subject == mac {
		r.drop(mac, l)
	}
}

func (r *Router) drop(mac string, l *link) {
	r.mu.Lock()
	if r.open[mac] == l {
		delete(r.open, mac)
	}
	l.retired = true
	r.mu.Unlock()
}

func (r *Router) release(l *link) {
	r.mu.Lock()
	l.users--
	unused := l.retired && l.users == 0 && l.ep != nil
	r.mu.Unlock()
	if unused {
		_ = l.ep.Close()
	}
}

func (r *Router) Hello(ctx context.Context, mac string) (contract.Hello, error) {
	// value: what the far binary says on the connection open now: its version and its calls.
	l, hello, _, err := r.connect(ctx, machine.Ref{Name: mac})
	if err == nil {
		r.release(l)
	}
	return hello, err
}

func (r *Router) Drop(mac string) {
	// value: the connection to mac is not kept: the next call dials it again.
	r.mu.Lock()
	l, ok := r.open[mac]
	r.mu.Unlock()
	if ok {
		r.drop(mac, l)
		r.mu.Lock()
		unused := l.users == 0 && l.ep != nil
		r.mu.Unlock()
		if unused {
			_ = l.ep.Close()
		}
	}
}

func (r *Router) Close() {
	r.mu.Lock()
	open := r.open
	r.open = map[string]*link{}
	r.mu.Unlock()
	for _, l := range open {
		select {
		case <-l.done:
			if l.ep != nil {
				_ = l.ep.Close()
			}
		default:
		}
	}
}

func (r *Router) Asks(name string, in json.RawMessage) []string {
	// value: what a call's input asks of the binary that runs it, by this
	// binary's registry (call.Registry.Asks).
	return r.registry.Asks(name, in)
}

func (r *Router) Guide(target machine.Ref, name string) call.Meta {
	// value: a call run on this machine as this binary's registry declares
	// it, the act family it is guided as and the act it repairs; a zero
	// Meta for a call at another machine.
	h, ok := r.registry.Lookup(name)
	if !ok || (!r.local(target) && (target.On != "" || target.Name != r.thisMac.Ref.Name)) {
		return call.Meta{}
	}
	return h.Meta()
}

func (r *Router) Served() contract.Hello {
	return serve.Local(r.registry, r.thisMac, r.reach.Version).Hello()
}

func (r *Router) Serve(ctx context.Context, target machine.Ref, name string, in json.RawMessage, p call.Progress) (any, error) {
	// invariant: a server answers for its own machine and for its VMs alone: a
	// frame for this machine runs here, one for one of its VMs rides its
	// engine's connection to that VM, and nothing hops to a third machine.
	if err := r.notVM(target); err != nil {
		return nil, err
	}
	if err := r.author(ctx, name); err != nil {
		return nil, err
	}
	vm, ok := r.vm(target)
	if !ok && r.inEngine(name) {
		var out json.RawMessage
		err := r.engine.Invoke(ctx, machine.Ref{}, name, in, &out, p)
		return out, err
	}
	if !ok {
		ctx = call.Recording(ctx)
		v, err := serve.Local(r.registry, r.thisMac, r.reach.Version).Invoke(ctx, target, name, in, p)
		r.keep(ctx, r.thisMac.Ref, name, in, v, err)
		return v, err
	}
	if v, ok := r.stopped(ctx, vm, name, in); ok {
		return v, nil
	}
	l, _, err := r.endpoint(ctx, vm, name, in)
	if err != nil {
		return nil, err
	}
	defer r.release(l)
	out, err := l.ep.Invoke(ctx, vm, name, in, p)
	r.keep(ctx, vm, name, in, out, err)
	if err != nil {
		r.broke(vm.Mac(), l, err)
	}
	return out, err
}

func (r *Router) ServeWatch(ctx context.Context, target machine.Ref, name string, in json.RawMessage, p call.Progress) (<-chan call.Update[any], error) {
	if err := r.notVM(target); err != nil {
		return nil, err
	}
	vm, ok := r.vm(target)
	if !ok {
		return serve.Local(r.registry, r.thisMac, r.reach.Version).Watch(ctx, target, name, in, p)
	}
	guest := func() (<-chan call.Update[any], error) {
		l, _, err := r.endpoint(ctx, vm, name, in)
		if err != nil {
			return nil, err
		}
		updates, err := l.ep.Watch(ctx, vm, name, in, p)
		if err != nil {
			r.broke(vm.Mac(), l, err)
			r.release(l)
			return nil, err
		}
		return wire(ctx, updates, func() { r.release(l) }), nil
	}
	if born, ok := r.unborn(ctx, vm, name, guest); ok {
		return born, nil
	}
	if v, ok := r.stopped(ctx, vm, name, in); ok {
		return once(v), nil
	}
	return guest()
}

// invariant: a watch of a VM of this Mac whose create still runs stays
// open through it: one update for each step the create reaches, then, the
// create ended, the watch of its guest, whose first answer is the first
// normal one; a guest that cannot be reached ends it with that refusal.
func (r *Router) unborn(ctx context.Context, vm machine.Ref, name string, guest func() (<-chan call.Update[any], error)) (<-chan call.Update[any], bool) {
	if r.reach.Unborn == nil || vm.On == "" || vm.On != r.thisMac.Ref.Name {
		return nil, false
	}
	births, ok := r.reach.Unborn(ctx, vm.Name, name)
	if !ok {
		return nil, false
	}
	out := make(chan call.Update[any])
	send := func(u call.Update[any]) bool {
		select {
		case out <- u:
			return true
		case <-ctx.Done():
			return false
		}
	}
	go func() {
		defer close(out)
		for v := range births {
			if !send(call.Update[any]{Value: v}) {
				return
			}
		}
		if ctx.Err() != nil {
			return
		}
		updates, err := guest()
		if err != nil {
			send(call.Update[any]{Err: err})
			return
		}
		for u := range updates {
			if !send(u) {
				return
			}
		}
	}()
	return out, true
}

// invariant: a call of a VM of this Mac that is stopped is answered by
// Reach.Stopped when it has an answer for it, in this process, once; any
// other goes to its guest.
func (r *Router) stopped(ctx context.Context, vm machine.Ref, name string, in json.RawMessage) (any, bool) {
	if r.reach.Stopped == nil || vm.On == "" || vm.On != r.thisMac.Ref.Name {
		return nil, false
	}
	return r.reach.Stopped(ctx, vm.Name, name, in)
}

func once(v any) <-chan call.Update[any] {
	out := make(chan call.Update[any], 1)
	out <- call.Update[any]{Value: v}
	close(out)
	return out
}

func (r *Router) vm(target machine.Ref) (machine.Ref, bool) {
	if target.Name == "" || target.On == "" && target.Name == r.thisMac.Ref.Name || target.On != "" && target.On != r.thisMac.Ref.Name {
		return machine.Ref{}, false
	}
	if r.reach.Locate == nil {
		return machine.Ref{}, false
	}
	if t, _ := r.reach.Locate(target.Name); t.On != r.thisMac.Ref.Name {
		return machine.Ref{}, false
	}
	return machine.Ref{Name: target.Name, On: r.thisMac.Ref.Name}, true
}

func Endpoint(c api.Client) call.Router {
	// value: a station.api/v2 server reached as a Router: each call a frame,
	// each watch its own connection, its updates in their wire form.
	return engineRow{c}
}

type engineRow struct{ c api.Client }

func (e engineRow) Invoke(ctx context.Context, target machine.Ref, name string, in, out any, p call.Progress) error {
	return e.c.Call(ctx, name, target, in, out, p)
}

func (e engineRow) Watch(ctx context.Context, _ machine.Ref, name string, in any, _ call.Progress) (<-chan call.Update[any], error) {
	raw, err := e.c.Watch(ctx, name, in)
	if err != nil {
		return nil, err
	}
	out := make(chan call.Update[any])
	go func() {
		defer close(out)
		for v := range raw {
			select {
			case out <- call.Update[any]{Value: v}:
			case <-ctx.Done():
				return
			}
		}
	}()
	return out, nil
}

// value: a VM of another Mac that does not answer is named as the owner
// asked for it: the VM, on that Mac (SPEC §8.1).
func (r *Router) named(t machine.Ref, err error) error {
	var e *fail.Error
	mac := t.Mac()
	if t.Name == mac || mac == r.thisMac.Ref.Name || !errors.As(err, &e) || e.Code != call.Unreachable || e.Subject != mac {
		return err
	}
	detail := map[string]string{"mac": mac}
	for k, v := range e.Detail {
		detail[k] = v
	}
	return fail.New(e.Type, call.VMMacUnreachable, t.Name, detail)
}

// value: a Mac that does not answer, or that names itself in its refusal,
// named as the owner reads it in its words (SPEC §2.5), its full name kept.
func (r *Router) labeled(mac string, err error) error {
	var e *fail.Error
	if r.reach.Label == nil || !errors.As(err, &e) {
		return err
	}
	if (e.Code != call.Unreachable && e.Code != call.NoStation || e.Subject != mac) && e.Detail["mac"] != mac {
		return err
	}
	detail := map[string]string{"label": r.reach.Label(mac)}
	for k, v := range e.Detail {
		detail[k] = v
	}
	return fail.New(e.Type, e.Code, e.Subject, detail)
}
