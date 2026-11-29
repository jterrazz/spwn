package readers_test

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"runtime"
	"slices"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/jterrazz/studio-station/apps/engine/core/call"
	"github.com/jterrazz/studio-station/apps/engine/core/fail"
	"github.com/jterrazz/studio-station/apps/engine/core/machine"
	"github.com/jterrazz/studio-station/apps/engine/engine"
	"github.com/jterrazz/studio-station/apps/engine/engine/readers"
	"github.com/jterrazz/studio-station/apps/engine/engine/store"
)

// value: a clock whose sleeps end only when the test moves it, and which
// counts the sleeps begun so a test moves it once its sleeper is asleep.
type turned struct {
	mu    sync.Mutex
	now   time.Time
	moved chan struct{}
	begun int
}

func (c *turned) sleeps() int {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.begun
}

func (c *turned) Now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.now
}

func (c *turned) advance(d time.Duration) {
	c.mu.Lock()
	c.now = c.now.Add(d)
	close(c.moved)
	c.moved = make(chan struct{})
	c.mu.Unlock()
}

func (c *turned) Sleep(ctx context.Context, d time.Duration) error {
	c.mu.Lock()
	until := c.now.Add(d)
	c.begun++
	c.mu.Unlock()
	for {
		c.mu.Lock()
		now, moved := c.now, c.moved
		c.mu.Unlock()
		if !now.Before(until) {
			return nil
		}
		select {
		case <-moved:
		case <-ctx.Done():
			return ctx.Err()
		}
	}
}

// value: another Mac's engine.state as the Router reaches it: each watch
// counted, answered by the test's frames, or refused while down.
type farMac struct {
	mu      sync.Mutex
	watches int
	down    bool
	frames  chan call.Update[any]
}

func (f *farMac) Invoke(context.Context, machine.Ref, string, any, any, call.Progress) error {
	return errors.New("not asked")
}

func (f *farMac) Watch(_ context.Context, _ machine.Ref, _ string, _ any, _ call.Progress) (<-chan call.Update[any], error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.watches++
	if f.down {
		return nil, &fail.Error{Type: fail.Unreachable, Message: "mac-mini does not answer"}
	}
	f.frames = make(chan call.Update[any], 4)
	return f.frames, nil
}

func (f *farMac) count() int {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.watches
}

func (f *farMac) send(t *testing.T, fr engine.StateFrame) {
	t.Helper()
	raw, err := json.Marshal(fr)
	if err != nil {
		t.Fatal(err)
	}
	f.mu.Lock()
	frames := f.frames
	f.mu.Unlock()
	frames <- call.Update[any]{Value: json.RawMessage(raw)}
}

// value: the other Macs of a test, each reached by its name.
type farMacs map[string]*farMac

func (f farMacs) Invoke(context.Context, machine.Ref, string, any, any, call.Progress) error {
	return errors.New("not asked")
}

func (f farMacs) Watch(ctx context.Context, m machine.Ref, name string, in any, p call.Progress) (<-chan call.Update[any], error) {
	return f[m.Name].Watch(ctx, m, name, in, p)
}

func eventually(t *testing.T, what string, ok func() bool) {
	t.Helper()
	for range 1_000_000 {
		if ok() {
			return
		}
		runtime.Gosched()
	}
	t.Fatalf("never: %s", what)
}

const (
	guardedMac = "macbook-pro"
	guardedVM  = "linux-1"
)

// value: This Mac beside two others, mac-mini and mac-studio: its readers own
// its keys, its board wrote its acts, and mac-studio's link holds that Mac's.
type guarded struct {
	c            *turned
	st           *store.Store
	set          *readers.Set
	mini, studio *farMac
	// value: whether This Mac's reader reads its VM, whether that reading
	// fails, and whether This Mac has read nothing of itself yet.
	hosts, vmFails, unread atomic.Bool

	mu      sync.Mutex
	logged  []string
	dropped []string
	macs    []string
	marks   int
}

const (
	guardedActs  = store.Key("acts:" + guardedMac)
	guardedVMKey = store.Key("overview:" + guardedVM)
	guardedMini  = store.Key("mac:mac-mini")
)

func guardedOwn() []store.Key {
	return []store.Key{
		store.Of(store.FamilyMac, guardedMac), store.Of(store.FamilyPorts, guardedMac), store.Of(store.FamilyAwake, guardedMac),
		store.Of(store.FamilyNode, ""), store.Of(store.FamilyRecords, ""), store.Of(store.FamilyTailnet, ""), store.Of(store.FamilyVault, ""),
	}
}

func guardedStudio() []store.Key {
	return []store.Key{store.Of(store.FamilyMac, "mac-studio"), store.Of(store.FamilyOverview, "studio-vm")}
}

func forged() engine.SliceOut {
	return engine.SliceOut{Value: json.RawMessage(`{"Name":"forged"}`), State: string(store.Fresh)}
}

func newGuarded(t *testing.T, miniDown, hosts bool) *guarded {
	t.Helper()
	r := &guarded{c: &turned{now: time.Date(2026, 11, 29, 9, 0, 0, 0, time.UTC), moved: make(chan struct{})}, mini: &farMac{down: miniDown}, studio: &farMac{}, macs: []string{"mac-mini", "mac-studio"}}
	r.hosts.Store(hosts)
	r.st = store.New(store.EpochOf(r.c.now, 1), r.c.now, word)
	owner := map[string]string{"Name": "the owner's"}
	own := &readers.Reader{Name: "own", Read: func(context.Context, *store.Snapshot) readers.Reading {
		if r.unread.Load() {
			return readers.Reading{}
		}
		got := readers.Reading{Owns: guardedOwn()}
		for _, k := range got.Owns {
			got.Puts = append(got.Puts, store.Put{Key: k, Value: owner})
		}
		return got
	}}
	vm := &readers.Reader{Name: "vm", Read: func(context.Context, *store.Snapshot) readers.Reading {
		switch {
		case !r.hosts.Load():
			return readers.Reading{}
		case r.vmFails.Load():
			return readers.Reading{Owns: []store.Key{guardedVMKey}, Failed: map[store.Key]string{guardedVMKey: store.WhyLate}}
		}
		return readers.Reading{Owns: []store.Key{guardedVMKey}, Puts: []store.Put{{Key: guardedVMKey, Value: owner}}}
	}}
	far := &readers.Far{
		Calls: farMacs{"mac-mini": r.mini, "mac-studio": r.studio, "mini-vm": &farMac{}}, ThisMac: guardedMac,
		Macs: func() []string {
			r.mu.Lock()
			defer r.mu.Unlock()
			return slices.Clone(r.macs)
		},
		Log: func(line string) {
			r.mu.Lock()
			defer r.mu.Unlock()
			r.logged = append(r.logged, line)
		},
		Drop: func(mac string) {
			r.mu.Lock()
			defer r.mu.Unlock()
			r.dropped = append(r.dropped, mac)
		},
	}
	r.set = readers.New(readers.Options{Store: r.st, Clock: r.c, Run: func(f func()) { f() }, Readers: []*readers.Reader{own, vm}, Far: far})
	if err := r.st.Put(store.Put{Key: guardedActs, Value: owner, ReadAt: r.c.now}); err != nil {
		t.Fatal(err)
	}
	return r
}

func (r *guarded) open(t *testing.T) {
	t.Helper()
	r.set.Tick(t.Context(), false)
	r.mini.mu.Lock()
	down := r.mini.down
	r.mini.mu.Unlock()
	if down {
		return
	}
	fit := engine.FitOf(engine.StateRevision, engine.StateRevision)
	r.mini.send(t, engine.StateFrame{Event: engine.StateOpened, Epoch: "m/1", Fit: &fit})
	r.mark(t)
}

func (r *guarded) start(t *testing.T) {
	t.Helper()
	r.open(t)
	fit := engine.FitOf(engine.StateRevision, engine.StateRevision)
	r.studio.send(t, engine.StateFrame{Event: engine.StateOpened, Epoch: "s/1", Fit: &fit})
	r.studio.send(t, engine.StateFrame{Event: engine.StateSnapshot, Rev: 1, Slices: map[string]engine.SliceOut{
		string(guardedStudio()[0]): {Value: json.RawMessage(`{"Name":"mac-studio"}`), State: string(store.Fresh)},
		string(guardedStudio()[1]): {Value: json.RawMessage(`{}`), State: string(store.Fresh)},
	}})
	eventually(t, "the studio's slices are copied", func() bool { return r.st.Now().Slices[guardedStudio()[1]].State == store.Fresh })
}

// value: every frame the mini sent before this one is copied or refused.
func (r *guarded) mark(t *testing.T) {
	t.Helper()
	r.marks++
	name := fmt.Sprintf("mark-%d", r.marks)
	r.mini.send(t, engine.StateFrame{Event: engine.StateChanged, Slices: map[string]engine.SliceOut{
		string(guardedMini): {Value: json.RawMessage(`{"Name":"` + name + `"}`), State: string(store.Fresh)},
	}})
	eventually(t, "the mini's "+name+" is copied", func() bool { return strings.Contains(string(r.st.Now().Slices[guardedMini].Raw), name) })
}

func (r *guarded) kept(keys ...store.Key) map[store.Key]string {
	now := r.st.Now()
	out := map[store.Key]string{}
	for _, k := range keys {
		sl, held := now.Slices[k]
		out[k] = fmt.Sprintf("held %v, %s %q, read at %s: %s", held, sl.State, sl.Why, stampOf(sl.ReadAt), sl.Raw)
	}
	return out
}

func stampOf(at time.Time) string { return at.UTC().Format(time.RFC3339) }

func (r *guarded) unchanged(t *testing.T, after string, before map[store.Key]string) {
	t.Helper()
	now := r.kept(slices.Collect(maps.Keys(before))...)
	for _, k := range slices.Sorted(maps.Keys(before)) {
		if now[k] != before[k] {
			t.Errorf("after %s, %s is\n  %s\nwant it as it was\n  %s", after, k, now[k], before[k])
		}
	}
}

func (r *guarded) refusals(k store.Key) int {
	r.mu.Lock()
	defer r.mu.Unlock()
	n := 0
	for _, line := range r.logged {
		if strings.Contains(line, "key "+string(k)+" ") {
			n++
		}
	}
	return n
}

func (r *guarded) silence(t *testing.T) {
	t.Helper()
	r.mini.mu.Lock()
	r.mini.down = true
	r.mini.mu.Unlock()
	r.mu.Lock()
	links := len(r.macs)
	r.mu.Unlock()
	eventually(t, "every link's watchdog is asleep", func() bool { return r.c.sleeps() == links })
	r.c.advance(45 * time.Second)
	eventually(t, "the silent mini's link is dropped", func() bool {
		r.mu.Lock()
		defer r.mu.Unlock()
		return slices.Contains(r.dropped, "mac-mini")
	})
}

func protectedKeys() []store.Key {
	return append(append(guardedOwn(), guardedActs, guardedVMKey), guardedStudio()...)
}

func TestAFarMacWritesAndRemovesOnlyItsOwnKeys(t *testing.T) {
	for _, k := range protectedKeys() {
		t.Run(string(k), func(t *testing.T) {
			r := newGuarded(t, false, true)
			r.start(t)
			before := r.kept(protectedKeys()...)

			r.mini.send(t, engine.StateFrame{Event: engine.StateSnapshot, Rev: 2, Slices: map[string]engine.SliceOut{
				string(guardedMini): {Value: json.RawMessage(`{"Name":"mac-mini"}`), State: string(store.Fresh)},
				string(k):           forged(),
			}})
			r.mark(t)
			r.unchanged(t, "a snapshot that names it", before)

			r.mini.send(t, engine.StateFrame{Event: engine.StateChanged, Rev: 3, Slices: map[string]engine.SliceOut{
				string(k): {State: string(store.Stale), Why: "forged"},
			}})
			r.mark(t)
			r.unchanged(t, "a change that fails it", before)

			r.mini.send(t, engine.StateFrame{Event: engine.StateChanged, Rev: 4, Gone: []string{string(k)}})
			r.mark(t)
			r.unchanged(t, "a change that names it gone", before)

			if n := r.refusals(k); n != 1 {
				t.Errorf("%d lines of the log name %s, want 1: a refused key is said once, never per frame: %q", n, k, r.logged)
			}
		})
	}
}

func TestAFarMacWritesNoKeyOfThisMacsOrAnotherMacsBeforeTheirFirstReading(t *testing.T) {
	r := newGuarded(t, false, false)
	r.unread.Store(true)
	r.open(t)
	unheld := append(guardedOwn(), store.Of(store.FamilyPorts, "mac-studio"))
	before := r.kept(unheld...)
	named := map[string]engine.SliceOut{string(guardedMini): {Value: json.RawMessage(`{"Name":"mac-mini"}`), State: string(store.Fresh)}}
	for _, k := range unheld {
		if k.Family() != store.FamilyMac {
			named[string(k)] = forged()
		}
	}
	r.mini.send(t, engine.StateFrame{Event: engine.StateSnapshot, Rev: 2, Slices: named})
	r.mark(t)
	r.unchanged(t, "a snapshot that names them", before)
	r.silence(t)
	r.unchanged(t, "the mini's silence", before)
}

func TestAKeyThatCameToNameAnotherMacIsNotFailedByTheMacThatHeldIt(t *testing.T) {
	r := newGuarded(t, false, true)
	r.start(t)
	vm := store.Of(store.FamilyOverview, "mini-vm")
	r.mini.send(t, engine.StateFrame{Event: engine.StateSnapshot, Rev: 2, Slices: map[string]engine.SliceOut{
		string(guardedMini): {Value: json.RawMessage(`{"Name":"mac-mini"}`), State: string(store.Fresh)},
		string(vm):          {Value: json.RawMessage(`{}`), State: string(store.Fresh)},
	}})
	r.mark(t)
	if got := r.st.Now().Slices[vm]; got.State != store.Fresh {
		t.Fatalf("%s: %q, want the mini's VM copied fresh", vm, got.State)
	}

	r.mu.Lock()
	r.macs = append(r.macs, "mini-vm")
	r.mu.Unlock()
	r.set.Tick(t.Context(), false)
	before := r.kept(vm)
	r.silence(t)
	r.unchanged(t, "the silence of the mini, once the records name mini-vm as a Mac", before)
}

func TestAFarMacThatGoesSilentFailsNothingOfThisMacs(t *testing.T) {
	r := newGuarded(t, false, true)
	r.start(t)
	mine := append(guardedOwn(), guardedActs, guardedVMKey)
	claimed := map[string]engine.SliceOut{string(guardedMini): {Value: json.RawMessage(`{"Name":"mac-mini"}`), State: string(store.Fresh)}}
	for _, k := range mine {
		if k.Family() != store.FamilyMac {
			claimed[string(k)] = forged()
		}
	}
	before := r.kept(mine...)
	r.mini.send(t, engine.StateFrame{Event: engine.StateSnapshot, Rev: 2, Slices: claimed})
	r.mark(t)
	r.unchanged(t, "a snapshot that claims them", before)

	r.silence(t)
	if got := r.st.Now().Slices[guardedMini]; got.State != store.Stale || got.Why != store.WhyUnreachable {
		t.Fatalf("the silent mini's own slice: %s %q, want stale as unreachable", got.State, got.Why)
	}
	r.unchanged(t, "the mini's silence", before)
}

func TestAVMThisMacReadsIsItsOwnFromItsFirstReading(t *testing.T) {
	for _, tc := range []struct {
		name  string
		fails bool
		want  store.State
	}{{"read", false, store.Fresh}, {"not read", true, store.Unread}} {
		t.Run(tc.name, func(t *testing.T) {
			r := newGuarded(t, false, false)
			r.vmFails.Store(tc.fails)
			r.start(t)
			r.mini.send(t, engine.StateFrame{Event: engine.StateSnapshot, Rev: 2, Slices: map[string]engine.SliceOut{
				string(guardedMini):  {Value: json.RawMessage(`{"Name":"mac-mini"}`), State: string(store.Fresh)},
				string(guardedVMKey): forged(),
			}})
			r.mark(t)

			r.hosts.Store(true)
			r.set.Tick(t.Context(), false)
			got := r.st.Now().Slices[guardedVMKey]
			if got.State != tc.want || strings.Contains(string(got.Raw), "forged") {
				t.Fatalf("at This Mac's first reading of its VM: %s %s, want %s and nothing another Mac wrote", got.State, got.Raw, tc.want)
			}
			before := r.kept(guardedVMKey)

			r.mini.send(t, engine.StateFrame{Event: engine.StateChanged, Rev: 3, Slices: map[string]engine.SliceOut{string(guardedVMKey): forged()}})
			r.mark(t)
			r.unchanged(t, "a change that names it", before)
			r.mini.send(t, engine.StateFrame{Event: engine.StateChanged, Rev: 4, Gone: []string{string(guardedVMKey)}})
			r.mark(t)
			r.unchanged(t, "a change that names it gone", before)
			if _, held := r.set.Held()["mac-mini"][string(guardedVMKey)]; held {
				t.Errorf("%s is remembered as the mini's: an engine after this one would bring it back", guardedVMKey)
			}
			r.silence(t)
			r.unchanged(t, "the mini's silence", before)
		})
	}
}

func TestARememberedCopyBringsBackOnlyItsOwnMacsKeys(t *testing.T) {
	r := newGuarded(t, true, true)
	miniVM, studioPorts := store.Of(store.FamilyOverview, "mini-vm"), store.Of(store.FamilyPorts, "mac-studio")
	held := map[string]engine.SliceOut{
		string(guardedMini): {Value: json.RawMessage(`{"Name":"remembered"}`), State: string(store.Fresh), ReadAt: "2026-11-29T08:59:00Z"},
		string(miniVM):      {Value: json.RawMessage(`{}`), State: string(store.Fresh), ReadAt: "2026-11-29T08:59:00Z"},
		string(studioPorts): forged(),
	}
	mine := append(guardedOwn(), guardedActs, guardedVMKey)
	for _, k := range mine {
		held[string(k)] = forged()
	}
	r.set.Remember(engine.Held{"mac-mini": held})
	for _, k := range append(guardedOwn(), guardedActs) {
		if _, kept := r.set.Held()["mac-mini"][string(k)]; kept {
			t.Errorf("%s is remembered as the mini's: what an older engine copied of it is dropped when it is taken", k)
		}
	}

	r.start(t)
	now := r.st.Now()
	for _, k := range mine {
		if sl := now.Slices[k]; sl.State != store.Fresh || sl.Why != "" || !strings.Contains(string(sl.Raw), "the owner's") {
			t.Errorf("%s: %s %q %s, want This Mac's own, fresh", k, sl.State, sl.Why, sl.Raw)
		}
	}
	if sl, ok := now.Slices[studioPorts]; ok {
		t.Errorf("%s is held, %s %q %s: the mini's memory names another Mac", studioPorts, sl.State, sl.Why, sl.Raw)
	}
	for _, k := range []store.Key{guardedMini, miniVM} {
		if sl := now.Slices[k]; sl.State != store.Stale || sl.Why != store.WhyUnreachable || sl.Value == nil {
			t.Errorf("%s: %s %q with value %v, want the mini's remembered slice, stale as unreachable", k, sl.State, sl.Why, sl.Value)
		}
	}
}

func TestASilentMacGoesStaleOnceAndIsDialledAgainOnTheBackoff(t *testing.T) {
	c := &turned{now: time.Date(2026, 11, 21, 9, 0, 0, 0, time.UTC), moved: make(chan struct{})}
	st := store.New(store.EpochOf(c.now, 1), c.now, word)
	mini := &farMac{}
	var dropped []string
	var mu sync.Mutex
	far := &readers.Far{Calls: mini, Macs: func() []string { return []string{"mac-mini"} }, Drop: func(mac string) {
		mu.Lock()
		defer mu.Unlock()
		dropped = append(dropped, mac)
	}}
	set := readers.New(readers.Options{Store: st, Clock: c, Run: func(f func()) { f() }, Far: far})
	ctx := t.Context()
	key := store.Of(store.FamilyMac, "mac-mini")

	set.Tick(ctx, false)
	fit := engine.FitOf(engine.StateRevision, engine.StateRevision)
	mini.send(t, engine.StateFrame{Event: engine.StateOpened, Epoch: "e/1", Fit: &fit})
	mini.send(t, engine.StateFrame{Event: engine.StateSnapshot, Rev: 3, Slices: map[string]engine.SliceOut{
		string(key): {Value: json.RawMessage(`{"Name":"mac-mini"}`), State: string(store.Fresh)},
	}})
	eventually(t, "the mini's slice is copied fresh", func() bool { return st.Now().Slices[key].State == store.Fresh })

	mini.mu.Lock()
	mini.down = true
	mini.mu.Unlock()
	eventually(t, "the watchdog is asleep", func() bool { return c.sleeps() == 1 })
	c.advance(45 * time.Second)
	eventually(t, "45 s with no frame marks the mini stale", func() bool { return st.Now().Slices[key].State == store.Stale })
	eventually(t, "the silent mini's link is dropped", func() bool {
		mu.Lock()
		defer mu.Unlock()
		return len(dropped) > 0
	})
	got := st.Now().Slices[key]
	if got.Why != store.WhyUnreachable || got.Value == nil {
		t.Fatalf("a silent mini's slice: why %q, value %v; want unreachable with its last value", got.Why, got.Value)
	}
	mu.Lock()
	if !slices.Equal(dropped, []string{"mac-mini"}) {
		t.Errorf("links dropped: %v, want the mini's once", dropped)
	}
	mu.Unlock()

	for _, step := range []struct {
		after time.Duration
		dials int
	}{{4 * time.Second, 1}, {time.Second, 2}, {9 * time.Second, 2}, {time.Second, 3}, {29 * time.Second, 3}, {time.Second, 4}} {
		c.advance(step.after)
		set.Tick(ctx, false)
		if n := mini.count(); n != step.dials {
			t.Fatalf("at %s: %d watches, want %d (backoff 5 s, 10 s, 30 s)", c.Now().Sub(time.Date(2026, 11, 21, 9, 0, 45, 0, time.UTC)), n, step.dials)
		}
	}
}

func TestARememberedMacComesBackOnlyWhenItDoesNotAnswer(t *testing.T) {
	key := store.Of(store.FamilyMac, "mac-mini")
	held := engine.Held{"mac-mini": {string(key): {Value: json.RawMessage(`{"Name":"remembered"}`), State: string(store.Fresh), ReadAt: "2026-11-21T08:59:00Z"}}}
	open := func(down bool) (*store.Store, *farMac) {
		c := &turned{now: time.Date(2026, 11, 21, 9, 0, 0, 0, time.UTC), moved: make(chan struct{})}
		st := store.New(store.EpochOf(c.now, 1), c.now, word)
		mini := &farMac{down: down}
		far := &readers.Far{Calls: mini, Macs: func() []string { return []string{"mac-mini"} }}
		set := readers.New(readers.Options{Store: st, Clock: c, Run: func(f func()) { f() }, Far: far})
		set.Remember(held)
		set.Tick(t.Context(), false)
		return st, mini
	}

	st, mini := open(false)
	fit := engine.FitOf(engine.StateRevision, engine.StateRevision)
	mini.send(t, engine.StateFrame{Event: engine.StateOpened, Epoch: "e/1", Fit: &fit})
	mini.send(t, engine.StateFrame{Event: engine.StateSnapshot, Rev: 3, Slices: map[string]engine.SliceOut{
		string(key): {Value: json.RawMessage(`{"Name":"answered"}`), State: string(store.Fresh)},
	}})
	eventually(t, "the mini's answer is copied", func() bool { return st.Now().Slices[key].State == store.Fresh })
	if got := st.Now(); got.Rev != 1 || !strings.Contains(string(got.Slices[key].Raw), "answered") {
		t.Fatalf("a mini that answers: rev %d, slice %s; want its answer alone, at rev 1 as with no memory", got.Rev, got.Slices[key].Raw)
	}

	st, _ = open(true)
	got := st.Now().Slices[key]
	if got.State != store.Stale || got.Why != store.WhyUnreachable || !strings.Contains(string(got.Raw), "remembered") {
		t.Fatalf("a mini that does not answer: %s %q %s; want its remembered slice, stale as unreachable", got.State, got.Why, got.Raw)
	}
}

func TestAMacIsCopiedUnderTheNameThisMacRegisteredItUnder(t *testing.T) {
	c := &turned{now: time.Date(2026, 11, 24, 9, 0, 0, 0, time.UTC), moved: make(chan struct{})}
	st := store.New(store.EpochOf(c.now, 1), c.now, word)
	mini := &farMac{}
	far := &readers.Far{Calls: mini, Macs: func() []string { return []string{"mac-mini-new"} }}
	set := readers.New(readers.Options{Store: st, Clock: c, Run: func(f func()) { f() }, Far: far})
	set.Tick(t.Context(), false)

	registered, self := store.Of(store.FamilyMac, "mac-mini-new"), store.Of(store.FamilyMac, "mac-001.lan")
	ports, selfPorts := store.Of(store.FamilyPorts, "mac-mini-new"), store.Of(store.FamilyPorts, "mac-001.lan")
	vm := store.Of(store.FamilyOverview, "development-linux-mini")
	fit := engine.FitOf(engine.StateRevision, engine.StateRevision)
	mini.send(t, engine.StateFrame{Event: engine.StateOpened, Epoch: "e/1", Fit: &fit})
	mini.send(t, engine.StateFrame{Event: engine.StateSnapshot, Rev: 3, Slices: map[string]engine.SliceOut{
		string(self):      {Value: json.RawMessage(`{"Name":"mac-001.lan","ThisMac":true}`), State: string(store.Fresh)},
		string(selfPorts): {Value: json.RawMessage(`{"name":"mac-001.lan"}`), State: string(store.Fresh)},
		string(vm):        {Value: json.RawMessage(`{}`), State: string(store.Fresh)},
	}})
	eventually(t, "the mini's answer is copied", func() bool {
		return st.Now().Slices[selfPorts].State == store.Fresh || st.Now().Slices[ports].State == store.Fresh
	})

	now := st.Now()
	for _, k := range []store.Key{registered, ports, vm} {
		if now.Slices[k].State != store.Fresh {
			t.Errorf("%s: %q, want fresh: a Mac's answer is This Mac's under the name it registered", k, now.Slices[k].State)
		}
	}
	for _, k := range []store.Key{self, selfPorts} {
		if _, held := now.Slices[k]; held {
			t.Errorf("%s is held: the name a Mac gives itself names no Mac of This Mac", k)
		}
	}

	mini.send(t, engine.StateFrame{Event: engine.StateChanged, Rev: 4, Slices: map[string]engine.SliceOut{
		string(self): {Value: json.RawMessage(`{"Name":"mac-001.lan","ThisMac":true,"Asleep":true}`), State: string(store.Fresh)},
	}})
	eventually(t, "the change is copied", func() bool {
		return strings.Contains(string(st.Now().Slices[registered].Raw), "Asleep")
	})
	if _, held := st.Now().Slices[self]; held {
		t.Errorf("%s is held after a change: a change names the Mac as its snapshot did", self)
	}
}

func TestARememberedMacComesBackUnderTheNameThisMacRegisteredItUnder(t *testing.T) {
	c := &turned{now: time.Date(2026, 11, 24, 9, 0, 0, 0, time.UTC), moved: make(chan struct{})}
	st := store.New(store.EpochOf(c.now, 1), c.now, word)
	self, registered := store.Of(store.FamilyMac, "mac-001.lan"), store.Of(store.FamilyMac, "mac-mini-new")
	held := engine.Held{"mac-mini-new": {string(self): {Value: json.RawMessage(`{"Name":"mac-001.lan"}`), State: string(store.Fresh), ReadAt: "2026-11-24T08:59:00Z"}}}
	far := &readers.Far{Calls: &farMac{down: true}, Macs: func() []string { return []string{"mac-mini-new"} }}
	set := readers.New(readers.Options{Store: st, Clock: c, Run: func(f func()) { f() }, Far: far})
	set.Remember(held)
	set.Tick(t.Context(), false)

	got := st.Now()
	if sl := got.Slices[registered]; sl.State != store.Stale || sl.Value == nil {
		t.Errorf("%s: %q with value %v, want its remembered slice, stale", registered, sl.State, sl.Value)
	}
	if _, ok := got.Slices[self]; ok {
		t.Errorf("%s is held: a remembered copy comes back under the registered name", self)
	}
}
