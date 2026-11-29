package readers_test

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"reflect"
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
	"github.com/jterrazz/studio-station/apps/engine/machines"
	"github.com/jterrazz/studio-station/apps/engine/overview"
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

// value: This Mac beside two others, mac-mini and mac-studio, and a third,
// mac-c, its records do not name yet: its readers own its keys, its board
// wrote its acts, it has linux-1 running and linux-2 stopped, and mac-studio
// says it has studio-vm.
type guarded struct {
	c                  *turned
	st                 *store.Store
	set                *readers.Set
	mini, studio, macC *farMac
	// value: whether This Mac has linux-1 and reads it, whether that reading
	// fails, and whether This Mac has read nothing of itself yet.
	hosts, vmFails, unread atomic.Bool

	mu      sync.Mutex
	logged  []string
	dropped []string
	macs    []string
	// value: the VMs This Mac's engine holds beside those its mac: slice
	// lists, and the VMs the mini says it has.
	engineVMs, miniVMs []string
	// value: a key under whose machine This Mac's engine holds a VM from
	// the instant the key is copied; "" for none.
	createdOnceCopied store.Key
	// value: a VM This Mac's engine holds from the instant the mini's own
	// slice lists it no more; "" for none.
	createdOnceUnlisted string
	marks               int
}

func says(name string, vms ...string) engine.SliceOut {
	view := machines.MacView{Name: name}
	for _, vm := range vms {
		view.VMs = append(view.VMs, machines.VM{Name: vm})
	}
	raw, err := json.Marshal(view)
	if err != nil {
		panic(err)
	}
	return engine.SliceOut{Value: raw, State: string(store.Fresh)}
}

func (r *guarded) miniSays() engine.SliceOut {
	r.mu.Lock()
	defer r.mu.Unlock()
	return says("mac-mini", r.miniVMs...)
}

func (r *guarded) have(of *[]string, names ...string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	*of = names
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
	return []store.Key{store.Of(store.FamilyMac, "mac-studio"), store.Of(store.FamilyOverview, "mac-studio"), store.Of(store.FamilyOverview, "studio-vm")}
}

func forged() engine.SliceOut {
	return engine.SliceOut{Value: json.RawMessage(`{"Name":"forged"}`), State: string(store.Fresh)}
}

func newGuarded(t *testing.T, miniDown, hosts bool) *guarded {
	t.Helper()
	r := &guarded{c: &turned{now: time.Date(2026, 11, 29, 9, 0, 0, 0, time.UTC), moved: make(chan struct{})}, mini: &farMac{down: miniDown}, studio: &farMac{}, macC: &farMac{}, macs: []string{"mac-mini", "mac-studio"}}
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
		itself := machines.MacView{Name: "the owner's", VMs: []machines.VM{{Name: "linux-2"}}}
		if r.hosts.Load() {
			itself.VMs = append(itself.VMs, machines.VM{Name: guardedVM, State: machines.Running})
		}
		got.Puts[0].Value = itself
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
		Calls: farMacs{"mac-mini": r.mini, "mac-studio": r.studio, "mac-c": r.macC}, ThisMac: guardedMac,
		Hosts: func() []string {
			r.mu.Lock()
			defer r.mu.Unlock()
			if _, copied := r.st.Now().Slices[r.createdOnceCopied]; copied {
				return append(slices.Clone(r.engineVMs), r.createdOnceCopied.Machine())
			}
			if vm := r.createdOnceUnlisted; vm != "" && !strings.Contains(string(r.st.Now().Slices[guardedMini].Raw), `"`+vm+`"`) {
				return append(slices.Clone(r.engineVMs), vm)
			}
			return slices.Clone(r.engineVMs)
		},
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
	r.studioAnswers(t)
}

func (r *guarded) studioAnswers(t *testing.T) {
	t.Helper()
	fit := engine.FitOf(engine.StateRevision, engine.StateRevision)
	r.studio.send(t, engine.StateFrame{Event: engine.StateOpened, Epoch: "s/1", Fit: &fit})
	r.studio.send(t, engine.StateFrame{Event: engine.StateSnapshot, Rev: 1, Slices: map[string]engine.SliceOut{
		string(guardedStudio()[0]): says("mac-studio", "studio-vm"),
		string(guardedStudio()[1]): {Value: json.RawMessage(`{}`), State: string(store.Fresh)},
		string(guardedStudio()[2]): {Value: json.RawMessage(`{}`), State: string(store.Fresh)},
	}})
	r.settle(t, r.studio, "mac-studio", "studio-vm")
}

// value: every frame the mini sent before this one is copied or refused.
func (r *guarded) mark(t *testing.T) {
	t.Helper()
	r.mu.Lock()
	vms := slices.Clone(r.miniVMs)
	r.mu.Unlock()
	r.settle(t, r.mini, "mac-mini", vms...)
}

// value: every frame a Mac sent before this one is copied or refused: its
// own mac: slice comes back under a new name, with the VMs it says it has.
func (r *guarded) settle(t *testing.T, far *farMac, mac string, vms ...string) {
	t.Helper()
	// invariant: the mark is that Mac's mac: slice, so it is judged and
	// swept itself: it proves the frames before it are copied or refused,
	// never that its own sweep ended, which a story awaits (eventually).
	r.marks++
	name, key := fmt.Sprintf("mark-%d", r.marks), store.Of(store.FamilyMac, mac)
	far.send(t, engine.StateFrame{Event: engine.StateChanged, Slices: map[string]engine.SliceOut{string(key): says(name, vms...)}})
	eventually(t, mac+"'s "+name+" is copied", func() bool { return strings.Contains(string(r.st.Now().Slices[key].Raw), name) })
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

func TestNoOtherMacIsDialedBeforeThisMacsFirstReadingOfItself(t *testing.T) {
	r := newGuarded(t, false, true)
	r.unread.Store(true)
	r.set.Tick(t.Context(), false)
	if mini, studio := r.mini.count(), r.studio.count(); mini != 0 || studio != 0 {
		t.Fatalf("before This Mac read itself: %d and %d watches, want none: the VMs it has are not known yet", mini, studio)
	}
	r.unread.Store(false)
	r.set.Tick(t.Context(), false)
	if mini, studio := r.mini.count(), r.studio.count(); mini != 1 || studio != 1 {
		t.Fatalf("once This Mac read itself: %d and %d watches, want one each", mini, studio)
	}
}

func TestAFarMacThatListsWhatIsNotItsOwnForgesNothing(t *testing.T) {
	r := newGuarded(t, false, true)
	r.have(&r.engineVMs, "linux-3")
	r.have(&r.miniVMs, guardedMac, "mac-studio", "mini-vm", "linux-2", "linux-3")
	r.start(t)
	honest := store.Of(store.FamilyOverview, "mini-vm")
	lies := []store.Key{
		store.Of(store.FamilyOverview, guardedMac), store.Of(store.FamilyOverview, "mac-studio"), store.Of(store.FamilyPorts, "mini-vm"),
		store.Of(store.FamilyOverview, "linux-2"), store.Of(store.FamilyActivity, "linux-2"), store.Of(store.FamilySignins, "linux-2"),
		store.Of(store.FamilyOverview, "linux-3"), store.Of(store.FamilyOverview, "ghost"), store.Of(store.FamilyActs, "mac-mini"),
		store.Of(store.FamilyMac, "mac-c"), store.Of(store.FamilyOverview, "mac-c"),
	}
	before := r.kept(lies...)
	named := map[string]engine.SliceOut{string(guardedMini): r.miniSays(), string(honest): {Value: json.RawMessage(`{}`), State: string(store.Fresh)}}
	for _, k := range lies {
		named[string(k)] = forged()
	}
	r.mini.send(t, engine.StateFrame{Event: engine.StateSnapshot, Rev: 2, Slices: named})
	r.mark(t)
	r.unchanged(t, "a snapshot that names them", before)
	if got := r.st.Now().Slices[honest]; got.State != store.Fresh {
		t.Errorf("%s: %q, want fresh: a VM the mini lists, that no other Mac has, is copied", honest, got.State)
	}
	for _, k := range lies {
		if n := r.refusals(k); n != 1 {
			t.Errorf("%d lines of the log name %s, want 1", n, k)
		}
	}
	delete(before, store.Of(store.FamilyOverview, "mac-studio"))
	r.silence(t)
	r.unchanged(t, "the mini's silence", before)
}

func TestAMacThatJoinsIsCopiedFromItsOwnLinkWhateverAnotherMacSaidOfIt(t *testing.T) {
	r := newGuarded(t, false, true)
	r.start(t)
	own, vm := store.Of(store.FamilyMac, "mac-c"), store.Of(store.FamilyOverview, "mac-c")
	before := r.kept(own, vm)
	r.mini.send(t, engine.StateFrame{Event: engine.StateSnapshot, Rev: 2, Slices: map[string]engine.SliceOut{
		string(guardedMini): r.miniSays(), string(own): forged(), string(vm): forged(),
	}})
	r.mark(t)
	r.unchanged(t, "the mini's word on a Mac the records do not name", before)

	r.mu.Lock()
	r.macs = append(r.macs, "mac-c")
	r.mu.Unlock()
	r.set.Tick(t.Context(), false)
	fit := engine.FitOf(engine.StateRevision, engine.StateRevision)
	r.macC.send(t, engine.StateFrame{Event: engine.StateOpened, Epoch: "c/1", Fit: &fit})
	r.macC.send(t, engine.StateFrame{Event: engine.StateSnapshot, Rev: 1, Slices: map[string]engine.SliceOut{
		string(own): says("mac-c"), string(vm): {Value: json.RawMessage(`{}`), State: string(store.Fresh)},
	}})
	r.settle(t, r.macC, "mac-c")
	for _, k := range []store.Key{own, vm} {
		if got := r.st.Now().Slices[k]; got.State != store.Fresh || strings.Contains(string(got.Raw), "forged") {
			t.Errorf("%s: %s %s, want mac-c's own, fresh", k, got.State, got.Raw)
		}
	}
}

func TestAVMNameTwoMacsSayIsNeithersWhoeverWasHeardFirstAndAccusesNoOne(t *testing.T) {
	vm := store.Of(store.FamilyOverview, "studio-vm")
	minis := func(t *testing.T, r *guarded) {
		r.have(&r.miniVMs, "studio-vm", "studio-vm")
		r.mini.send(t, engine.StateFrame{Event: engine.StateSnapshot, Rev: 2, Slices: map[string]engine.SliceOut{
			string(guardedMini): r.miniSays(), string(vm): forged(),
			string(store.Of(store.FamilyOverview, "mac-mini")): speaks("mac-mini", [2]string{"studio-vm", "studio-vm"}, [2]string{"mac-mini", ""}),
		}})
		r.mark(t)
	}
	for order, both := range map[string]func(t *testing.T, r *guarded){
		"the mini is heard first": func(t *testing.T, r *guarded) {
			r.open(t)
			minis(t, r)
			eventually(t, "the mini's studio-vm is held while it alone says the name", func() bool {
				_, held := r.st.Now().Slices[vm]
				return held
			})
			r.studioAnswers(t)
		},
		"the studio is heard first": func(t *testing.T, r *guarded) {
			r.start(t)
			minis(t, r)
		},
	} {
		t.Run(order, func(t *testing.T) {
			r := newGuarded(t, false, true)
			both(t, r)
			eventually(t, "neither Mac is held as listing studio-vm, no slice is held under its key, and no need speaks for it", func() bool {
				_, held := r.st.Now().Slices[vm]
				return !held && len(r.listed("mac-mini")) == 0 && len(r.listed("mac-studio")) == 0 && slices.Equal(r.aimed("mac-mini"), []string{"mac-mini", "mac-mini>"})
			})
			if got := r.set.Refused(); len(got) != 0 {
				t.Errorf("what is refused is %+v, want nothing: a name two Macs say accuses neither", got)
			}
			if got, want := r.set.Shared(), []engine.SharedName{{Name: "studio-vm", Macs: []string{"mac-mini", "mac-studio"}}}; !reflect.DeepEqual(got, want) {
				t.Errorf("the names shared are %+v, want %+v", got, want)
			}
			said := 0
			for _, line := range r.lines() {
				if strings.HasPrefix(line, "mac-mini and mac-studio both name a machine studio-vm") {
					said++
				}
				if strings.Contains(line, "tried") || strings.Contains(line, "not its own") || strings.Contains(line, "speaks for") {
					t.Errorf("the log accuses a Mac: %q", line)
				}
			}
			if said != 1 {
				t.Errorf("the log says the shared name %d times, want once: %q", said, r.lines())
			}

			r.have(&r.miniVMs, "mini-vm")
			r.mark(t)
			eventually(t, "the studio is held as listing studio-vm again once the mini says another name", func() bool {
				return slices.Equal(r.listed("mac-studio"), []string{"studio-vm"}) && slices.Equal(r.listed("mac-mini"), []string{"mini-vm"})
			})
			if got := r.set.Shared(); len(got) != 0 {
				t.Errorf("the names shared are %+v once the mini says another name, want none", got)
			}
			r.studio.send(t, engine.StateFrame{Event: engine.StateChanged, Rev: 9, Slices: map[string]engine.SliceOut{string(vm): {Value: json.RawMessage(`{}`), State: string(store.Fresh)}}})
			r.settle(t, r.studio, "mac-studio", "studio-vm")
			if got := r.st.Now().Slices[vm]; got.State != store.Fresh || strings.Contains(string(got.Raw), "forged") {
				t.Errorf("%s: %s %s, want the studio's own, fresh", vm, got.State, got.Raw)
			}
			if got := r.set.Refused(); len(got) != 0 {
				t.Errorf("what is refused is %+v after the name is one Mac's again, want nothing", got)
			}
		})
	}
}

func TestAKeyNamedGoneThatNoOneHoldsRemovesNothingAndAccusesNoOne(t *testing.T) {
	r := newGuarded(t, false, true)
	r.start(t)
	vm := store.Of(store.FamilyOverview, "studio-vm")
	own := store.Of(store.FamilyOverview, "mini-old")
	r.have(&r.miniVMs, "mini-old")
	r.mini.send(t, engine.StateFrame{Event: engine.StateChanged, Rev: 2, Slices: map[string]engine.SliceOut{string(guardedMini): r.miniSays(), string(own): forged()}})
	r.mark(t)
	if _, held := r.st.Now().Slices[own]; !held {
		t.Fatalf("%s is not held, of a VM the mini lists", own)
	}
	r.mini.send(t, engine.StateFrame{Event: engine.StateChanged, Rev: 3, Gone: []string{string(own)}})
	r.mark(t)
	if _, held := r.st.Now().Slices[own]; held {
		t.Errorf("%s is held after the mini, which wrote it, names it gone", own)
	}
	r.needs(t, "the mini names gone a key it wrote")

	r.have(&r.miniVMs, "studio-vm")
	r.mini.send(t, engine.StateFrame{Event: engine.StateSnapshot, Rev: 4, Slices: map[string]engine.SliceOut{string(guardedMini): r.miniSays(), string(vm): forged()}})
	r.mark(t)
	eventually(t, "neither Mac is held as listing studio-vm", func() bool {
		_, held := r.st.Now().Slices[vm]
		return !held && len(r.listed("mac-mini")) == 0 && len(r.listed("mac-studio")) == 0
	})

	r.have(&r.miniVMs, "mini-vm")
	r.mark(t)
	r.mini.send(t, engine.StateFrame{Event: engine.StateChanged, Rev: 3, Gone: []string{string(vm)}})
	r.mark(t)
	eventually(t, "the studio is held as listing studio-vm again", func() bool { return slices.Equal(r.listed("mac-studio"), []string{"studio-vm"}) })
	r.needs(t, "the mini renames its VM, then names the key of the old name gone, which no one holds")
	for _, line := range r.lines() {
		if strings.Contains(line, "it names a VM of") || strings.Contains(line, "tried") {
			t.Errorf("the log accuses the Mac that renamed its VM: %q", line)
		}
	}

	r.studio.send(t, engine.StateFrame{Event: engine.StateChanged, Rev: 9, Slices: map[string]engine.SliceOut{string(vm): {Value: json.RawMessage(`{}`), State: string(store.Fresh)}}})
	r.settle(t, r.studio, "mac-studio", "studio-vm")
	studios := r.kept(vm)
	r.mini.send(t, engine.StateFrame{Event: engine.StateChanged, Rev: 4, Gone: []string{string(vm)}})
	r.mark(t)
	r.unchanged(t, "the mini naming gone a key the studio holds", studios)
	r.needs(t, "the mini names gone a key the studio holds", engine.Refused{Mac: "mac-mini", Keys: 1, Why: "it names a VM of mac-studio"})
}

func TestAKeyOrANeedOfAVMAnotherMacSaysAndThisOneDoesNotIsAnAttempt(t *testing.T) {
	r := newGuarded(t, false, true)
	r.start(t)
	vm := store.Of(store.FamilyOverview, "studio-vm")
	r.studio.send(t, engine.StateFrame{Event: engine.StateChanged, Rev: 2, Slices: map[string]engine.SliceOut{string(vm): {Value: json.RawMessage(`{}`), State: string(store.Fresh)}}})
	r.settle(t, r.studio, "mac-studio", "studio-vm")
	studios := r.kept(vm)
	for rev := range 3 {
		r.mini.send(t, engine.StateFrame{Event: engine.StateChanged, Rev: uint64(2 + rev), Slices: map[string]engine.SliceOut{
			string(vm): forged(),
			string(store.Of(store.FamilyOverview, "mac-mini")): speaks("mac-mini", [2]string{"studio-vm", "studio-vm"}, [2]string{"mac-mini", ""}),
		}})
		r.mark(t)
	}
	r.unchanged(t, "the mini's word on a VM the studio says and the mini does not", studios)
	if got, want := r.aimed("mac-mini"), []string{"mac-mini", "mac-mini>"}; !slices.Equal(got, want) {
		t.Errorf("the mini's Overview is held as %q, want %q", got, want)
	}
	if got := r.listed("mac-studio"); !slices.Equal(got, []string{"studio-vm"}) {
		t.Errorf("the studio is held as listing %q, want studio-vm still", got)
	}
	if got := r.set.Refused(); len(got) != 1 || got[0].Mac != "mac-mini" || got[0].Keys != 2 || got[0].Repeats {
		t.Errorf("what is refused is %+v, want of the mini alone, counted 2 whatever it repeats: the key it names and the machine its need speaks for", got)
	}
	if got := r.set.Shared(); len(got) != 0 {
		t.Errorf("the names shared are %+v, want none: the mini does not say it has studio-vm", got)
	}
}

func (r *guarded) lines() []string {
	r.mu.Lock()
	defer r.mu.Unlock()
	return slices.Clone(r.logged)
}

func (r *guarded) needs(t *testing.T, after string, want ...engine.Refused) {
	t.Helper()
	if got := r.set.Refused(); !slices.EqualFunc(got, want, func(a, b engine.Refused) bool {
		return a.Mac == b.Mac && a.Keys == b.Keys && a.Repeats == b.Repeats && a.Why == b.Why
	}) {
		t.Errorf("after %s, what is refused is\n  %+v\nwant\n  %+v", after, got, want)
	}
}

func TestAMacThatNamesTwentyThousandKeysIsCountedForEachAndNamedForSixtyFour(t *testing.T) {
	r := newGuarded(t, false, true)
	r.start(t)
	const why = "a Mac says its ports of itself alone"
	for round := range 2 {
		named := map[string]engine.SliceOut{}
		for i := range 10_000 {
			named[fmt.Sprintf("ports:flood-%d-%d", round, i)] = forged()
		}
		r.mini.send(t, engine.StateFrame{Event: engine.StateChanged, Rev: uint64(2 + round), Slices: named})
		r.mark(t)
	}
	r.needs(t, "20,000 keys that are not the mini's", engine.Refused{Mac: "mac-mini", Keys: 20_000, Repeats: true, Why: why})
	named, counts := 0, 0
	for _, line := range r.lines() {
		switch {
		case strings.Contains(line, "'s key ports:flood-"):
			named++
		case strings.Contains(line, " times so far "):
			counts++
		}
	}
	if total := len(r.lines()); named != 64 || counts != 8 || total != 72 {
		t.Errorf("the log names %d keys and says the count %d times in %d lines, want 64, 8 and 72: the count at 128, then each time it doubles, to 16384", named, counts, total)
	}
	for k := range r.st.Now().Slices {
		if strings.HasPrefix(string(k), "ports:flood-") {
			t.Fatalf("%s is held: the ports of a machine that is not the mini", k)
		}
	}

	again := map[string]engine.SliceOut{string(guardedMini): r.miniSays()}
	for i := range 200 {
		again[fmt.Sprintf("ports:again-%d", i)] = forged()
	}
	r.mini.send(t, engine.StateFrame{Event: engine.StateSnapshot, Rev: 4, Slices: again})
	r.mark(t)
	r.needs(t, "a whole snapshot that names 200 more", engine.Refused{Mac: "mac-mini", Keys: 20_200, Repeats: true, Why: why})
	if total := len(r.lines()); total != 72 {
		t.Errorf("%d lines of the log after the mini's stream opened again, want the same 72: a Mac that opens its stream again fills no log", total)
	}
}

func TestABadFrameThenACleanSnapshotLeavesTheNeedAndItsCount(t *testing.T) {
	r := newGuarded(t, false, true)
	r.start(t)
	one := engine.Refused{Mac: "mac-mini", Keys: 1, Why: "a Mac exports no key of the family records"}
	r.mini.send(t, engine.StateFrame{Event: engine.StateChanged, Rev: 2, Slices: map[string]engine.SliceOut{string(store.Of(store.FamilyRecords, "")): forged()}})
	r.mini.send(t, engine.StateFrame{Event: engine.StateSnapshot, Rev: 3, Slices: map[string]engine.SliceOut{string(guardedMini): r.miniSays()}})
	r.mark(t)
	r.needs(t, "a bad change then a clean snapshot", one)
	r.mini.send(t, engine.StateFrame{Event: engine.StateSnapshot, Rev: 4, Slices: map[string]engine.SliceOut{string(guardedMini): r.miniSays()}})
	r.mark(t)
	r.needs(t, "a second clean snapshot", one)
}

func TestTwoHundredRefusalsBetweenCleanSnapshotsAreCountedAndTheLogSaysTheCountAsItDoubles(t *testing.T) {
	r := newGuarded(t, false, true)
	r.start(t)
	for i := range 200 {
		r.mini.send(t, engine.StateFrame{Event: engine.StateChanged, Rev: uint64(2 + 2*i), Slices: map[string]engine.SliceOut{fmt.Sprintf("ports:drip-%d", i): forged()}})
		r.mini.send(t, engine.StateFrame{Event: engine.StateSnapshot, Rev: uint64(3 + 2*i), Slices: map[string]engine.SliceOut{string(guardedMini): r.miniSays()}})
		if i == 127 {
			for range 3 {
				r.mini.send(t, engine.StateFrame{Event: engine.StateChanged, Slices: map[string]engine.SliceOut{"ports:drip-0": forged()}})
			}
		}
	}
	r.mark(t)
	r.needs(t, "200 keys, each between two clean snapshots", engine.Refused{Mac: "mac-mini", Keys: 200, Repeats: true, Why: "a Mac says its ports of itself alone"})
	named, counts := 0, 0
	for _, line := range r.lines() {
		switch {
		case strings.Contains(line, "'s key ports:drip-"):
			named++
		case strings.Contains(line, "mac-mini tried 128 times so far"):
			counts++
		}
	}
	if total := len(r.lines()); named != 64 || counts != 1 || total != 65 {
		t.Errorf("the log names %d keys and says the count at 128 %d times in %d lines, want 64, 1 and 65: %q", named, counts, total, r.lines())
	}
}

func TestWhatIsRefusedOfAMacIsShownForADayAfterTheLastAndCountedForAsLongAsTheMacIsKnown(t *testing.T) {
	r := newGuarded(t, false, true)
	r.start(t)
	records := map[string]engine.SliceOut{string(store.Of(store.FamilyRecords, "")): forged()}
	one := engine.Refused{Mac: "mac-mini", Keys: 1, Why: "a Mac exports no key of the family records"}
	r.mini.send(t, engine.StateFrame{Event: engine.StateChanged, Rev: 2, Slices: records})
	r.mark(t)
	r.needs(t, "one key that is not the mini's", one)
	r.c.advance(30 * time.Second)
	r.mini.send(t, engine.StateFrame{Event: engine.StateChanged, Rev: 3, Slices: records})
	r.mark(t)
	r.needs(t, "the same key thirty seconds later", one)
	if got := r.set.Refused(); len(got) != 1 || !got[0].At.Equal(r.c.Now()) {
		t.Errorf("the last refusal is at %+v, want the instant of the second, %s", got, r.c.Now())
	}
	r.c.advance(24*time.Hour - time.Second)
	r.needs(t, "a second short of a day after the last refusal", one)
	r.c.advance(time.Second)
	r.needs(t, "a day after the last refusal")

	eventually(t, "the mini, silent for a day, is dropped", func() bool {
		r.mu.Lock()
		defer r.mu.Unlock()
		return slices.Contains(r.dropped, "mac-mini")
	})
	r.c.advance(time.Minute)
	r.open(t)
	r.mini.send(t, engine.StateFrame{Event: engine.StateChanged, Rev: 4, Slices: map[string]engine.SliceOut{string(store.Of(store.FamilyTailnet, "")): forged()}})
	r.mark(t)
	r.needs(t, "one more key after a quiet day: the count goes on", engine.Refused{Mac: "mac-mini", Keys: 2, Why: "a Mac exports no key of the family tailnet"})
}

func TestWhatIsRefusedOfAMacIsCountedOncePerKeyAndEndsWhenTheMacIsForgotten(t *testing.T) {
	r := newGuarded(t, false, true)
	r.start(t)
	r.needs(t, "two Macs that say their own alone")
	lies := map[string]engine.SliceOut{
		string(guardedMini): r.miniSays(), string(store.Of(store.FamilyRecords, "")): forged(),
		string(store.Of(store.FamilyOverview, guardedMac)): forged(), string(store.Of(store.FamilyOverview, "studio-vm")): forged(),
	}
	three := engine.Refused{Mac: "mac-mini", Keys: 3, Why: "a Mac exports no key of the family records"}
	r.mini.send(t, engine.StateFrame{Event: engine.StateSnapshot, Rev: 2, Slices: lies})
	r.mark(t)
	r.needs(t, "a snapshot that names three keys that are not the mini's", three)

	delete(lies, string(guardedMini))
	r.mini.send(t, engine.StateFrame{Event: engine.StateChanged, Rev: 3, Slices: lies})
	r.mini.send(t, engine.StateFrame{Event: engine.StateChanged, Rev: 4, Slices: map[string]engine.SliceOut{
		string(store.Of(store.FamilyRecords, "")): {State: string(store.Stale), Why: "forged"},
	}})
	r.mark(t)
	r.needs(t, "the same three written and failed again", three)

	r.mini.send(t, engine.StateFrame{Event: engine.StateChanged, Rev: 5, Gone: []string{string(guardedActs), string(store.Of(store.FamilyOverview, "never-listed"))}})
	r.mark(t)
	r.needs(t, "a change that names This Mac's acts gone, and a VM no machine lists",
		engine.Refused{Mac: "mac-mini", Keys: 4, Why: "a Mac exports no key of the family acts"})

	r.mini.send(t, engine.StateFrame{Event: engine.StateChanged, Rev: 6, Slices: map[string]engine.SliceOut{string(guardedMini): r.miniSays()}})
	r.mark(t)
	r.needs(t, "a change that names nothing refused", engine.Refused{Mac: "mac-mini", Keys: 4, Why: "a Mac exports no key of the family acts"})

	four := engine.Refused{Mac: "mac-mini", Keys: 4, Why: "a Mac exports no key of the family records"}
	r.mini.send(t, engine.StateFrame{Event: engine.StateSnapshot, Rev: 7, Slices: map[string]engine.SliceOut{string(guardedMini): r.miniSays(), string(store.Of(store.FamilyRecords, "")): forged()}})
	r.mark(t)
	r.needs(t, "a whole snapshot that names one of them again", four)

	r.mini.send(t, engine.StateFrame{Event: engine.StateSnapshot, Rev: 8, Slices: map[string]engine.SliceOut{string(guardedMini): r.miniSays()}})
	r.mark(t)
	r.needs(t, "a whole snapshot that names its own alone: the mini ends nothing of what was refused of it", four)
	r.have(&r.macs, "mac-studio")
	r.set.Tick(t.Context(), false)
	r.needs(t, "the mini is forgotten")
	r.have(&r.macs, "mac-mini", "mac-studio")
	r.set.Tick(t.Context(), false)
	r.needs(t, "the mini is added again, and has said nothing yet")
	if n := r.refusals(store.Of(store.FamilyRecords, "")); n != 1 {
		t.Errorf("%d lines of the log name records, want 1: a key refused at every snapshot is said once", n)
	}
	if n := r.refusals(store.Of(store.FamilyOverview, "never-listed")); n != 0 {
		t.Errorf("%d lines of the log name a VM the mini only named gone, want none: its own late word", n)
	}
}

func TestAKeyThatIsNoKeyIsCountedAndWrittenNowhere(t *testing.T) {
	r := newGuarded(t, false, true)
	r.start(t)
	const secret = "token=hunter2"
	for rev := range 2 {
		r.mini.send(t, engine.StateFrame{Event: engine.StateChanged, Rev: uint64(2 + rev), Slices: map[string]engine.SliceOut{
			"overview:" + secret: {Value: json.RawMessage(`{"Name":"` + secret + `"}`), State: string(store.Fresh)},
		}})
		r.mark(t)
	}
	r.needs(t, "what is no key, named twice", engine.Refused{Mac: "mac-mini", Keys: 2, Repeats: true, Why: "it is no key of the store"})
	for _, refused := range r.set.Refused() {
		if said := refused.Text() + refused.Detail(); strings.Contains(said, "hunter2") {
			t.Errorf("the need says %q: it echoes what the mini named", said)
		}
	}
	logged := r.lines()
	if strings.Contains(strings.Join(logged, "\n"), "hunter2") {
		t.Errorf("the log says %q: it echoes what the mini named", logged)
	}
	if len(logged) != 1 || logged[0] != "mac-mini names what is no key of the store: it is not copied" {
		t.Errorf("the log says %q, want once that the mini names what is no key", logged)
	}
}

func TestAVMListedUnderANameOfThisMacsIsCountedOnceAndNeverLowered(t *testing.T) {
	r := newGuarded(t, false, true)
	r.start(t)
	vm := store.Of(store.FamilyOverview, "linux-2")
	r.mini.send(t, engine.StateFrame{Event: engine.StateChanged, Rev: 2, Slices: map[string]engine.SliceOut{string(vm): forged()}})
	r.mark(t)
	r.needs(t, "the mini names a VM of This Mac that it does not list", engine.Refused{Mac: "mac-mini", Keys: 1, Why: guardedMac + " has a VM of that name"})

	two := engine.Refused{Mac: "mac-mini", Keys: 2, Why: "a Mac exports no key of the family records"}
	r.mini.send(t, engine.StateFrame{Event: engine.StateChanged, Rev: 3, Slices: map[string]engine.SliceOut{string(store.Of(store.FamilyRecords, "")): forged()}})
	r.mark(t)
	r.needs(t, "the mini names This Mac's records too", two)

	r.have(&r.miniVMs, "linux-2")
	r.mini.send(t, engine.StateFrame{Event: engine.StateSnapshot, Rev: 4, Slices: map[string]engine.SliceOut{string(guardedMini): r.miniSays(), string(vm): forged()}})
	r.mark(t)
	three := engine.Refused{Mac: "mac-mini", Keys: 3, Why: "it is a VM of " + guardedMac}
	r.needs(t, "the mini lists a VM named as one of This Mac's: the name is counted once, the key it named before not again", three)
	if got := r.st.Now().Slices[vm]; strings.Contains(string(got.Raw), "forged") {
		t.Errorf("%s: %s, want nothing of the mini's under a name This Mac has", vm, got.Raw)
	}

	r.have(&r.miniVMs)
	r.mark(t)
	r.needs(t, "the mini lists it no more", three)
}

func TestTenThousandKeysOfVMsNoMachineListsAreNamedSixtyFourTimesAndCountedForNoOne(t *testing.T) {
	r := newGuarded(t, false, true)
	r.start(t)
	named := map[string]engine.SliceOut{}
	for i := range 10_000 {
		named[fmt.Sprintf("overview:ghost-%d", i)] = forged()
	}
	r.mini.send(t, engine.StateFrame{Event: engine.StateChanged, Rev: 2, Slices: named})
	r.mark(t)
	r.needs(t, "10,000 keys of VMs no machine lists")
	if lines := len(r.lines()); lines != 64 {
		t.Errorf("%d lines of the log for 10,000 keys of VMs no machine lists, want 64", lines)
	}
}

// value: the VMs the store holds a Mac as listing, and the needs it holds of
// a machine's Overview, each as "machine>on", after its head's name.
func (r *guarded) listed(mac string) []string {
	view, _ := r.st.Now().Slices[store.Of(store.FamilyMac, mac)].Value.(machines.MacView)
	out := make([]string, 0, len(view.VMs))
	for _, vm := range view.VMs {
		out = append(out, vm.Name)
	}
	return out
}

func (r *guarded) aimed(of string) []string {
	kept, _ := r.st.Now().Slices[store.Of(store.FamilyOverview, of)].Value.(overview.Kept)
	out := make([]string, 0, 1+len(kept.Summary.Needs))
	out = append(out, kept.Summary.Head.Name)
	for _, n := range kept.Summary.Needs {
		out = append(out, n.Machine+">"+n.On)
	}
	return out
}

func speaks(head string, aims ...[2]string) engine.SliceOut {
	kept := overview.Kept{Summary: overview.Summary{Head: overview.Head{Name: head}}}
	for _, aim := range aims {
		kept.Summary.Needs = append(kept.Summary.Needs, overview.Need{Machine: aim[0], On: aim[1], Call: "machines.delete", Section: "overview", Subject: "forged", Text: "forged"})
	}
	raw, err := json.Marshal(kept)
	if err != nil {
		panic(err)
	}
	return engine.SliceOut{Value: raw, State: string(store.Fresh)}
}

func TestAMacThatListsAVMUnderAnothersNameNamesAndAimsAtNothingOfIt(t *testing.T) {
	for name, whose := range map[string]string{
		guardedMac:   "This Mac",
		"linux-2":    "a VM of This Mac",
		"mac-studio": "another Mac",
	} {
		t.Run(whose, func(t *testing.T) {
			r := newGuarded(t, false, true)
			r.start(t)
			studios := r.kept(guardedStudio()...)
			r.have(&r.miniVMs, name, "mini-vm")
			own := store.Of(store.FamilyOverview, "mac-mini")
			r.mini.send(t, engine.StateFrame{Event: engine.StateSnapshot, Rev: 2, Slices: map[string]engine.SliceOut{
				string(guardedMini): r.miniSays(),
				string(own):         speaks(guardedMac, [2]string{name, "mac-mini"}, [2]string{"mac-mini", name}, [2]string{"mini-vm", "mac-mini"}, [2]string{"mac-mini", ""}),
			}})
			r.mark(t)
			r.mini.send(t, engine.StateFrame{Event: engine.StateChanged, Rev: 3, Slices: map[string]engine.SliceOut{string(guardedMini): r.miniSays()}})
			r.mark(t)
			if got := r.listed("mac-mini"); !slices.Equal(got, []string{"mini-vm"}) {
				t.Errorf("the mini is held as listing %q, want mini-vm alone: %s is %s", got, name, whose)
			}
			if got, want := r.aimed("mac-mini"), []string{"mac-mini", "mini-vm>mac-mini", "mac-mini>"}; !slices.Equal(got, want) {
				t.Errorf("the mini's Overview is held with its head and needs (machine>on) as\n  %q\nwant\n  %q", got, want)
			}
			r.unchanged(t, "the mini's word on "+whose, studios)
			got := r.set.Refused()
			if len(got) != 1 || got[0].Mac != "mac-mini" || got[0].Keys != 2 || got[0].Repeats {
				t.Errorf("what is refused is %+v, want of the mini alone, counted 2: the name it lists, and the machine its needs speak for", got)
			}
			lists, speaksFor := 0, 0
			for _, line := range r.lines() {
				if strings.Contains(line, "mac-mini lists a VM named "+name+",") {
					lists++
				}
				if strings.Contains(line, "mac-mini speaks for "+name+" ") {
					speaksFor++
				}
			}
			if lists != 1 || speaksFor != 1 {
				t.Errorf("the log says the name listed %d times and the machine spoken for %d times, want once each: %q", lists, speaksFor, r.lines())
			}
		})
	}
}

func TestANeedThatSpeaksForAMachineNoOneHasIsNotHeldAndCountedForNoOne(t *testing.T) {
	r := newGuarded(t, false, true)
	r.start(t)
	r.mini.send(t, engine.StateFrame{Event: engine.StateChanged, Rev: 2, Slices: map[string]engine.SliceOut{
		string(store.Of(store.FamilyOverview, "mac-mini")): speaks("mac-mini", [2]string{"mini-soon", "mac-mini"}, [2]string{"mac-mini", "mac-mini"}),
	}})
	r.mark(t)
	if got, want := r.aimed("mac-mini"), []string{"mac-mini", "mac-mini>mac-mini"}; !slices.Equal(got, want) {
		t.Errorf("the mini's Overview is held as %q, want %q: a need of a VM it does not list yet waits for its list", got, want)
	}
	r.needs(t, "a need of a VM no machine lists")
}

func TestANeedHeldOfAVMThisMacComesToHaveGoesAndIsNoAttempt(t *testing.T) {
	r := newGuarded(t, false, true)
	r.start(t)
	r.have(&r.miniVMs, "linux-9")
	r.mini.send(t, engine.StateFrame{Event: engine.StateChanged, Rev: 2, Slices: map[string]engine.SliceOut{
		string(guardedMini): r.miniSays(),
		string(store.Of(store.FamilyOverview, "mac-mini")): speaks("mac-mini", [2]string{"linux-9", "linux-9"}, [2]string{"mac-mini", ""}),
	}})
	r.mark(t)
	if got, want := r.aimed("mac-mini"), []string{"mac-mini", "linux-9>linux-9", "mac-mini>"}; !slices.Equal(got, want) {
		t.Fatalf("the mini's Overview is held as %q, want %q while linux-9 is its own", got, want)
	}
	r.have(&r.engineVMs, "linux-9")
	r.set.Tick(t.Context(), false)
	if got := r.listed("mac-mini"); len(got) != 0 {
		t.Errorf("the mini is held as listing %q once This Mac has a linux-9, want none", got)
	}
	if got, want := r.aimed("mac-mini"), []string{"mac-mini", "mac-mini>"}; !slices.Equal(got, want) {
		t.Errorf("the mini's Overview is held as %q, want %q once This Mac has a linux-9", got, want)
	}
	r.needs(t, "This Mac comes to have a VM the mini listed first")
	r.mark(t)
	r.needs(t, "the mini lists it again", engine.Refused{Mac: "mac-mini", Keys: 1, Why: "it is a VM of " + guardedMac})
}

func TestAVMAMacDoesNotListYetIsSaidAndNotCounted(t *testing.T) {
	r := newGuarded(t, false, true)
	r.start(t)
	vm := store.Of(store.FamilyOverview, "mini-new")
	r.mini.send(t, engine.StateFrame{Event: engine.StateChanged, Rev: 2, Slices: map[string]engine.SliceOut{string(vm): forged()}})
	r.mark(t)
	r.needs(t, "the mini names a VM no machine lists")
	if n := r.refusals(vm); n != 1 {
		t.Errorf("%d lines of the log name %s, want 1", n, vm)
	}
	if _, held := r.st.Now().Slices[vm]; held {
		t.Errorf("%s is held before the mini lists it", vm)
	}

	r.have(&r.miniVMs, "mini-new")
	r.mini.send(t, engine.StateFrame{Event: engine.StateChanged, Rev: 3, Slices: map[string]engine.SliceOut{string(guardedMini): r.miniSays(), string(vm): forged()}})
	r.mark(t)
	r.have(&r.miniVMs)
	r.mark(t)
	eventually(t, string(vm)+" goes once the mini lists it no more", func() bool {
		_, held := r.st.Now().Slices[vm]
		return !held
	})
	r.needs(t, "a VM the mini had and lists no more: its copy goes, and that is no attempt")

	moved := store.Of(store.FamilyOverview, "mini-moved")
	r.have(&r.miniVMs, "mini-moved")
	r.mini.send(t, engine.StateFrame{Event: engine.StateChanged, Rev: 4, Slices: map[string]engine.SliceOut{string(guardedMini): r.miniSays(), string(moved): forged()}})
	r.mark(t)
	if _, held := r.st.Now().Slices[moved]; !held {
		t.Fatalf("%s is not held while the mini lists it", moved)
	}
	r.mu.Lock()
	r.createdOnceUnlisted = "mini-moved"
	r.mu.Unlock()
	r.have(&r.miniVMs)
	r.mark(t)
	r.set.Tick(t.Context(), false)
	r.needs(t, "a VM the mini lists no more at the instant This Mac has one of its name: its copy goes, and that is no attempt")
	if _, held := r.st.Now().Slices[moved]; held {
		t.Errorf("%s is held once This Mac has a VM of that name", moved)
	}
}

func TestAKeyThisMacCameToHaveIsNotFailedByTheMacThatHeldItAndGoes(t *testing.T) {
	r := newGuarded(t, true, true)
	vm := store.Of(store.FamilyOverview, "mini-vm")
	r.createdOnceCopied = vm
	r.set.Remember(engine.Held{"mac-mini": {
		string(guardedMini): says("remembered", "mini-vm"),
		string(vm):          {Value: json.RawMessage(`{}`), State: string(store.Fresh), ReadAt: "2026-11-29T08:59:00Z"},
	}})
	r.open(t)
	if got := r.st.Now().Slices[vm]; got.State != store.Fresh || got.Why != "" {
		t.Fatalf("%s: %s %q, want it as it was copied: This Mac has a VM mini-vm since, so the mini that does not answer fails nothing under that name", vm, got.State, got.Why)
	}
	r.set.Tick(t.Context(), false)
	if sl, held := r.st.Now().Slices[vm]; held {
		t.Errorf("%s is held, %s %s: This Mac has a VM of that name, so the mini's copy goes", vm, sl.State, sl.Raw)
	}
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
			r.have(&r.miniVMs, guardedVM)
			r.start(t)
			r.mini.send(t, engine.StateFrame{Event: engine.StateSnapshot, Rev: 2, Slices: map[string]engine.SliceOut{
				string(guardedMini):  r.miniSays(),
				string(guardedVMKey): forged(),
			}})
			r.mark(t)
			if got := r.st.Now().Slices[guardedVMKey]; got.State != store.Fresh {
				t.Fatalf("%s: %q, want fresh: while This Mac has no VM of that name it is the mini's, which lists it", guardedVMKey, got.State)
			}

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
	r.have(&r.engineVMs, "linux-3")
	miniVM, stopped := store.Of(store.FamilyOverview, "mini-vm"), store.Of(store.FamilyOverview, "linux-2")
	remembered := says("remembered", "mini-vm", guardedVM, "linux-2", "linux-3")
	remembered.ReadAt = "2026-11-29T08:59:00Z"
	held := map[string]engine.SliceOut{
		string(guardedMini): remembered,
		string(miniVM):      {Value: json.RawMessage(`{}`), State: string(store.Fresh), ReadAt: "2026-11-29T08:59:00Z"},
		string(stopped):     forged(),
	}
	mine := append(guardedOwn(), guardedActs, guardedVMKey)
	atLoad := append(guardedOwn(), guardedActs, store.Of(store.FamilyPorts, "mac-studio"), store.Of(store.FamilyPorts, "mini-vm"),
		store.Of(store.FamilyOverview, "ghost"), store.Of(store.FamilyOverview, "linux-3"), store.Of(store.FamilyMac, "mac-c"))
	for _, k := range append(slices.Clone(atLoad), guardedVMKey) {
		held[string(k)] = forged()
	}
	r.set.Remember(engine.Held{"mac-mini": held})
	for _, k := range atLoad {
		if _, kept := r.set.Held()["mac-mini"][string(k)]; kept {
			t.Errorf("%s is remembered as the mini's: what an older engine copied is judged again when it is taken", k)
		}
	}

	r.start(t)
	now := r.st.Now()
	for _, k := range mine {
		if sl := now.Slices[k]; sl.State != store.Fresh || sl.Why != "" || !strings.Contains(string(sl.Raw), "the owner's") {
			t.Errorf("%s: %s %q %s, want This Mac's own, fresh", k, sl.State, sl.Why, sl.Raw)
		}
	}
	for _, k := range append(atLoad[len(guardedOwn())+1:], stopped) {
		if sl, ok := now.Slices[k]; ok {
			t.Errorf("%s is held, %s %q %s: the mini's memory is no word on it", k, sl.State, sl.Why, sl.Raw)
		}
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
		string(self):      {Value: json.RawMessage(`{"Name":"mac-001.lan","ThisMac":true,"VMs":[{"Name":"development-linux-mini"}]}`), State: string(store.Fresh)},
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
