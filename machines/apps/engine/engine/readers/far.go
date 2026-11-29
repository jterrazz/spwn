package readers

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"iter"
	"maps"
	"reflect"
	"slices"
	"strconv"
	"sync"
	"time"

	"github.com/jterrazz/studio-station/apps/engine/core/call"
	"github.com/jterrazz/studio-station/apps/engine/core/machine"
	"github.com/jterrazz/studio-station/apps/engine/engine"
	enginecalls "github.com/jterrazz/studio-station/apps/engine/engine/calls"
	"github.com/jterrazz/studio-station/apps/engine/engine/store"
	"github.com/jterrazz/studio-station/apps/engine/machines"
)

const (
	// value: a held stream that sends no frame for three of its ticks is
	// lost (ADR-070).
	farSilent = 45 * time.Second
	farWatch  = 15 * time.Second
	farBudget = 5 * time.Second
)

// value: how long a lost stream waits before it is dialed again, by how
// many times in a row it was lost: 5 s, 10 s, 30 s, then every minute.
func farWait(fails int) time.Duration {
	switch fails {
	case 0:
		return 5 * time.Second
	case 1:
		return 10 * time.Second
	case 2:
		return 30 * time.Second
	}
	return time.Minute
}

type Far struct {
	// value: the Router another Mac's engine.state is held through, over
	// the link it keeps to that Mac.
	Calls call.Router
	Store *store.Store
	Clock Clock
	// value: every other Mac of this Mac's records, read now.
	Macs func() []string
	// value: lets go of the link to a Mac, so the next watch dials it
	// again; nil keeps it.
	Drop func(mac string)
	// value: this Mac's own pace, which a held stream tells the other Mac.
	Pace func() Pace
	// value: the context a held stream of another Mac runs in, made from
	// the one that opens it; nil keeps that one.
	Following func(context.Context) context.Context
	// value: the name This Mac's own keys carry; no other Mac writes one.
	ThisMac string
	// value: takes a line of the engine's log; nil writes none.
	Log func(line string)

	// value: every VM This Mac has, running or not, as its engine holds
	// them from its start; nil names none.
	Hosts func() []string

	// invariant: held across a link's verdict on a key and the write it
	// admits, and by a reader that takes a key, so no write of another Mac
	// lands after This Mac's reader owns its key.
	writes sync.Mutex

	mu    sync.Mutex
	links map[string]*link
	held  engine.Held
	// value: what was refused of each Mac since it is in the records, or
	// since this engine started.
	refused map[string]*refusals
}

type refusals struct {
	// value: the refused keys the log named, farSaid at most, and whether it
	// said that the Mac names what is no key.
	said  map[store.Key]bool
	noKey bool
	// value: the refused keys remembered, farSaid at most, each counted once.
	seen map[store.Key]bool
	// value: the keys refused, a count that only grows; with repeats, each
	// refusal past the remembered keys and of what is no key counts too.
	count   int
	repeats bool
	// value: why the last one was refused, and when.
	why string
	at  time.Time
}

// value: how many refused keys of one Mac are remembered and named in the
// engine's log.
const farSaid = 64

// value: how long after the last refusal of a Mac its need is still raised.
const farQuiet = 24 * time.Hour

type link struct {
	cancel  context.CancelFunc
	running bool
	pace    Pace
	since   *engine.StateSince
	fails   int
	retry   time.Time
	keys    map[store.Key]bool
	// value: a slice as the Mac sent it, kept while a part of it is not
	// held, so the part comes back when the name is that Mac's again.
	sent  map[store.Key]any
	heard time.Time
	self  string
	// value: closed once the stream's first snapshot is copied, or it
	// failed.
	first chan struct{}
}

func (f *Far) Remember(held engine.Held) {
	// invariant: Remember comes before the first tick: what an engine before
	// this one copied of each Mac is held aside, and comes back only if that
	// Mac does not answer, kept as it was and marked stale; a Mac that
	// answers is copied from its own snapshot, so an engine that remembers
	// counts the revisions of one that does not.
	said := func(mac string) []string { return listed(mac, held[mac]) }
	c := claims{thisMac: f.ThisMac, macs: f.Macs(), vms: said, says: said}
	if f.Hosts != nil {
		c.mine = f.Hosts()
	}
	kept := make(engine.Held, len(held))
	for mac, copied := range held {
		self := selfOf(mac, maps.Keys(copied))
		kept[mac] = maps.Clone(copied)
		maps.DeleteFunc(kept[mac], func(k string, _ engine.SliceOut) bool {
			why, _ := c.refusal(mac, rename(mac, self, store.Key(k)))
			return why != ""
		})
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	f.held = kept
}

// value: the VMs a remembered copy of a Mac says that Mac has.
func listed(mac string, copied map[string]engine.SliceOut) []string {
	own := copied[string(store.Of(store.FamilyMac, selfOf(mac, maps.Keys(copied))))]
	var view macView
	if own.Value == nil || json.Unmarshal(own.Value, &view) != nil {
		return nil
	}
	return names(view.VMs)
}

func names(of []machines.VM) []string {
	out := make([]string, 0, len(of))
	for _, vm := range of {
		out = append(out, vm.Name)
	}
	return out
}

// value: what a verdict reads: This Mac's name and every VM it has, the
// other Macs of the records, and the VMs each of them says it has.
type claims struct {
	thisMac string
	mine    []string
	macs    []string
	vms     func(mac string) []string
	// value: the VMs a Mac says it has, as it sent them: those it is held
	// as listing and those held back from its list.
	says func(mac string) []string
}

func (f *Far) claims() claims {
	now := f.Store.Now()
	every := func(machines.VM) bool { return true }
	c := claims{thisMac: f.ThisMac, mine: vms(now, f.ThisMac, every), vms: func(mac string) []string { return vms(now, mac, every) }}
	if f.Hosts != nil {
		c.mine = append(c.mine, f.Hosts()...)
	}
	said := map[string][]string{}
	f.mu.Lock()
	c.macs = slices.Collect(maps.Keys(f.links))
	for mac, l := range f.links {
		if sent, parted := l.sent[store.Of(store.FamilyMac, mac)].(macView); parted {
			said[mac] = names(sent.VMs)
		}
	}
	f.mu.Unlock()
	c.says = func(mac string) []string {
		if sent, parted := said[mac]; parted {
			return sent
		}
		return c.vms(mac)
	}
	return c
}

func sharedBy(name, mac, other string) string {
	both := []string{mac, other}
	slices.Sort(both)
	return both[0] + " and " + both[1] + " both name a machine " + name + ": neither's is shown until one is renamed"
}

const whyNoKey = "it is no key of the store"

// invariant: what a Mac may say comes from which Mac its link reaches. A key of an exported family is admitted from
// the link to mac when its machine is mac itself, or a VM that mac's own
// mac: slice lists, in a family a Mac keeps of its VMs. It is refused when
// its machine is This Mac, a VM This Mac has, running or not, or another Mac
// of the records, or a VM another Mac is held as listing. with is set when
// the refusal is no attempt on what is another's: it names the machine that
// has a VM of the name too, when mac lists one, and mac itself for a VM no
// machine lists, as a Mac's new or deleted VM is until its list says so.
func (c claims) refusal(mac string, k store.Key) (why, with string) {
	m, family := k.Machine(), k.Family()
	switch _, err := store.ParseKey(string(k)); {
	case err != nil:
		return whyNoKey, ""
	case !family.Exported():
		return "a Mac exports no key of the family " + string(family), ""
	case m == c.thisMac:
		return "it is " + c.thisMac + "'s own", ""
	case m == mac:
		return "", ""
	case slices.Contains(c.macs, m):
		return "it names " + m + ", another Mac", ""
	case !family.Hosted():
		return "a Mac says its " + string(family) + " of itself alone", ""
	case slices.Contains(c.mine, m):
		if slices.Contains(c.vms(mac), m) {
			return c.thisMac + " has a VM of that name", c.thisMac
		}
		return c.thisMac + " has a VM of that name", ""
	}
	for _, other := range slices.Sorted(slices.Values(c.macs)) {
		if other == mac || !slices.Contains(c.says(other), m) {
			continue
		}
		if slices.Contains(c.says(mac), m) {
			return sharedBy(m, mac, other), other
		}
		return "it names a VM of " + other, ""
	}
	if !slices.Contains(c.vms(mac), m) {
		return mac + " lists no VM of that name", mac
	}
	return "", ""
}

// invariant: every put and failure of a link asks here, under writes; a
// refused key is said in the engine's log once, never per frame.
func (f *Far) admits(mac string, k store.Key) bool {
	why, with := f.claims().refusal(mac, k)
	if why == "" {
		return true
	}
	f.say(mac, k, why, with)
	return false
}

func (f *Far) say(mac string, k store.Key, why, with string) {
	f.tell(mac, k, mac+"'s key "+string(k)+" is not copied: "+why, why, with)
}

// value: what a Mac's admitted slice says of a machine that is not its own
// to name: the VM it lists or the machine a need speaks for, as the tally
// remembers it, the log's line, why, and with as a refusal's.
type spoken struct {
	id              store.Key
	said, why, with string
}

// invariant: a name a Mac gives beside its own is another's when it is This
// Mac, a VM This Mac has, another Mac of the records or a VM another Mac is
// already held as listing: the first held keeps the name. What is no name
// of a machine is another's too, and never said by its bytes.
func (c claims) anothers(mac, name string) (why, with string) {
	if _, err := store.ParseKey(string(store.Of(store.FamilyOverview, name))); err != nil {
		return whyNoKey, ""
	}
	switch {
	case name == mac:
		return "", ""
	case name == c.thisMac:
		return "it is " + c.thisMac, ""
	case slices.Contains(c.mine, name):
		return "it is a VM of " + c.thisMac, ""
	case slices.Contains(c.macs, name):
		return "it is " + name + ", another Mac", ""
	}
	for _, other := range slices.Sorted(slices.Values(c.macs)) {
		if other == mac || !slices.Contains(c.says(other), name) {
			continue
		}
		if slices.Contains(c.says(mac), name) {
			return sharedBy(name, mac, other), other
		}
		return "it is a VM of " + other, ""
	}
	return "", ""
}

// invariant: a Mac's own mac: slice is held without the VMs it lists under
// another's name, and an Overview from its link under its key's name,
// without the needs whose machine, or the machine their gesture runs at, is
// neither that Mac nor a VM it is held as listing. Each is a refusal like a
// key's; a need of a machine no one has waits for the Mac's list, and is no
// attempt.
func (c claims) own(mac string, k store.Key, v any) (any, []spoken) {
	var told []spoken
	switch held := v.(type) {
	case macView:
		if k != store.Of(store.FamilyMac, mac) {
			return v, nil
		}
		said, others := names(held.VMs), c.says
		c.says = func(of string) []string {
			if of == mac {
				return said
			}
			return others(of)
		}
		kept := make([]machines.VM, 0, len(held.VMs))
		for _, vm := range held.VMs {
			why, with := c.anothers(mac, vm.Name)
			switch {
			case why == "":
				kept = append(kept, vm)
			case with != "":
				told = append(told, spoken{id: store.Key("shared " + vm.Name), said: why, why: why, with: with})
			default:
				told = append(told, spoken{id: store.Key("lists " + vm.Name), said: mac + " lists a VM named " + vm.Name + ", which is not its own to name: " + why, why: why})
			}
		}
		if len(told) == 0 {
			return v, nil
		}
		held.VMs = kept
		return held, told
	case overviewKept:
		its := append([]string{mac}, c.vms(mac)...)
		held.Summary.Head.Name = k.Machine()
		kept := held.Summary.Needs[:0:0]
		for _, n := range held.Summary.Needs {
			if n.Machine == "" {
				n.Machine = k.Machine()
			}
			aim := ""
			for _, named := range []string{n.On, n.Machine} {
				if named != "" && !slices.Contains(its, named) {
					aim = named
				}
			}
			if aim == "" {
				kept = append(kept, n)
				continue
			}
			s := spoken{id: store.Key("speaks " + aim)}
			s.why, s.with = c.anothers(mac, aim)
			if s.why == "" {
				s.why, s.with = mac+" lists no VM of that name", mac
			}
			s.said = mac + " speaks for " + aim + " in a need, which is not shown: " + s.why
			if s.with != "" && s.with != mac {
				s.id, s.said = store.Key("shared "+aim), s.why
			}
			told = append(told, s)
		}
		held.Summary.Needs = kept
		return held, told
	}
	return v, nil
}

func (f *Far) tell(mac string, k store.Key, said, why, with string) {
	// invariant: a refusal of what is another's is counted for the need
	// This Mac's Overview raises, and nothing the refused Mac sends lowers
	// the count or ends the need: farSaid keys of a Mac are remembered, each
	// counted once; past them every refusal counts. The log names farSaid
	// keys of a Mac once each, says once that it names what is no key, never
	// its bytes, and says the count each time it doubles past farSaid. A
	// refusal that is no attempt (with) is said once and counted for no one.
	now := f.Clock.Now()
	f.mu.Lock()
	if f.refused == nil {
		f.refused = map[string]*refusals{}
	}
	r := f.refused[mac]
	if r == nil {
		r = &refusals{said: map[store.Key]bool{}, seen: map[store.Key]bool{}}
		f.refused[mac] = r
	}
	var lines []string
	name := func() {
		if !r.said[k] && len(r.said) < farSaid {
			r.said[k] = true
			lines = append(lines, said)
		}
	}
	before := r.count
	switch {
	case with != "":
		if other := f.refused[with]; other == nil || !other.said[k] {
			name()
		}
	case why == whyNoKey:
		r.count, r.repeats = r.count+1, true
		if !r.noKey {
			r.noKey = true
			lines = append(lines, mac+" names what is no key of the store: it is not copied")
		}
	case r.seen[k]:
	case len(r.seen) < farSaid:
		r.seen[k] = true
		r.count++
		name()
	default:
		r.count, r.repeats = r.count+1, true
	}
	if with == "" {
		r.why, r.at = why, now
	}
	if r.count > before && r.count > farSaid && r.count&(r.count-1) == 0 {
		lines = append(lines, mac+" tried "+strconv.Itoa(r.count)+" times so far to write or speak for what is not its own: none is copied")
	}
	f.mu.Unlock()
	for _, line := range lines {
		if f.Log != nil {
			f.Log(line)
		}
	}
}

func (f *Far) Refused() []engine.Refused {
	// invariant: one entry per Mac whose stream is refused a part of. What
	// was refused of it is said for farQuiet after the last refusal, and
	// counted for as long as the Mac is in the records and this engine runs:
	// no frame of that Mac ends it.
	now := f.Clock.Now()
	f.mu.Lock()
	defer f.mu.Unlock()
	var out []engine.Refused
	for _, mac := range slices.Sorted(maps.Keys(f.links)) {
		if kept := f.refused[mac]; kept != nil && kept.count > 0 && now.Sub(kept.at) < farQuiet {
			out = append(out, engine.Refused{Mac: mac, Keys: kept.count, Repeats: kept.repeats, Why: kept.why, At: kept.at})
		}
	}
	return out
}

func (f *Far) Shared() []engine.SharedName {
	// invariant: a VM name more than one other Mac says it has is no Mac's
	// while they do, whoever was heard first, and is told as such: read from
	// what each says now, counted for no one, ended when one says it no more.
	c := f.claims()
	by := map[string][]string{}
	for _, mac := range slices.Sorted(slices.Values(c.macs)) {
		for _, name := range c.says(mac) {
			if _, with := c.anothers(mac, name); with != "" && !slices.Contains(by[name], mac) {
				by[name] = append(by[name], mac)
			}
		}
	}
	out := make([]engine.SharedName, 0, len(by))
	for _, name := range slices.Sorted(maps.Keys(by)) {
		out = append(out, engine.SharedName{Name: name, Macs: by[name]})
	}
	return out
}

func (f *Far) fail(mac string, k store.Key, why string) {
	f.writes.Lock()
	defer f.writes.Unlock()
	if f.admits(mac, k) {
		_ = f.Store.Fail(k, why)
	}
}

func (f *Far) drop(l *link, k store.Key) {
	f.writes.Lock()
	defer f.writes.Unlock()
	f.release(l, k)
}

func (f *Far) gone(mac string, l *link, k store.Key) {
	// invariant: a key named gone is judged by what it would remove, never
	// by what the lists say at that instant. One this link wrote goes. One
	// another Mac's link wrote, or This Mac's own, stays, and is a refusal
	// like a write of it. One no one holds removes nothing and accuses no
	// one: it is a Mac's late word on a VM it renamed or deleted.
	f.writes.Lock()
	defer f.writes.Unlock()
	_, stored := f.Store.Now().Slices[k]
	f.mu.Lock()
	held := l.keys[k]
	f.mu.Unlock()
	switch {
	case held:
		f.release(l, k)
	case stored:
		why, _ := f.claims().refusal(mac, k)
		if why == "" {
			why = "another machine holds it"
		}
		f.say(mac, k, why, "")
	}
}

func (f *Far) release(l *link, k store.Key) {
	// invariant: a link removes only a copy it wrote, and only while no
	// other link wrote that key since.
	f.mu.Lock()
	held, elsewhere := l.keys[k], false
	delete(l.keys, k)
	delete(l.sent, k)
	for _, other := range f.links {
		elsewhere = elsewhere || (other != l && other.keys[k])
	}
	f.mu.Unlock()
	if held && !elsewhere {
		f.Store.Drop(k)
	}
}

func (f *Far) sweep(mac string, l *link) {
	// invariant: a copy the rules admit no longer goes: its VM is now This
	// Mac's, its Mac lists it no more, or another Mac lists that name too.
	f.writes.Lock()
	defer f.writes.Unlock()
	f.mu.Lock()
	keys := slices.Sorted(maps.Keys(l.keys))
	f.mu.Unlock()
	c := f.claims()
	for _, k := range keys {
		if why, with := c.refusal(mac, k); why != "" {
			// invariant: a copy that goes was the Mac's own when written: it
			// is said, and never counted as an attempt.
			if with == "" {
				with = mac
			}
			f.say(mac, k, why, with)
			f.release(l, k)
			continue
		}
		// invariant: what a held slice names is judged again, from what the
		// Mac sent, as what This Mac and the other Macs have moves: a part
		// comes back when its name is that Mac's again; what goes then was
		// the Mac's own when written, and is no attempt either.
		sl := f.Store.Now().Slices[k]
		f.mu.Lock()
		sent, parted := l.sent[k]
		f.mu.Unlock()
		if !parted {
			sent = sl.Value
		}
		v, told := c.own(mac, k, sent)
		for _, s := range told {
			if s.with == "" {
				s.with = mac
			}
			if s.why != whyNoKey {
				f.tell(mac, s.id, s.said, s.why, s.with)
			}
		}
		f.mu.Lock()
		delete(l.sent, k)
		if len(told) > 0 {
			l.sent[k] = sent
		}
		f.mu.Unlock()
		if sl.Value == nil || reflect.DeepEqual(v, sl.Value) {
			continue
		}
		_ = f.Store.Put(store.Put{Key: k, Value: v, ReadAt: sl.ReadAt})
		if sl.State != store.Fresh {
			_ = f.Store.Fail(k, sl.Why)
		}
		c = f.claims()
	}
}

func (f *Far) take(k store.Key) {
	// invariant: a key This Mac's reader takes is no longer any link's: the
	// copy another Mac left under it goes before the reader's own reading.
	f.writes.Lock()
	defer f.writes.Unlock()
	f.mu.Lock()
	held := false
	for _, l := range f.links {
		held = held || l.keys[k]
		delete(l.keys, k)
		delete(l.sent, k)
	}
	f.mu.Unlock()
	if held {
		f.Store.Drop(k)
	}
}

func (f *Far) Held() engine.Held {
	// value: what this engine copied of each other Mac, as Remember takes it.
	now := f.Store.Now()
	f.mu.Lock()
	defer f.mu.Unlock()
	out := engine.Held{}
	for mac, l := range f.links {
		for k := range l.keys {
			sl, ok := now.Slices[k]
			if !ok || sl.State == store.Unread {
				continue
			}
			if out[mac] == nil {
				out[mac] = map[string]engine.SliceOut{}
			}
			out[mac][string(k)] = engine.SliceOut{Value: sl.Raw, Hash: sl.Hash, ReadAt: stamp(sl.ReadAt), State: string(sl.State), Why: sl.Why}
		}
	}
	for mac, kept := range f.held {
		if out[mac] == nil {
			out[mac] = kept
		}
	}
	return out
}

func (f *Far) linkLocked(mac string) *link {
	if f.links == nil {
		f.links = map[string]*link{}
	}
	l, ok := f.links[mac]
	if !ok {
		l = &link{keys: map[store.Key]bool{}, sent: map[store.Key]any{}}
		f.links[mac] = l
	}
	return l
}

func (f *Far) Tick(ctx context.Context) {
	// invariant: ADR-072: every other Mac's engine.state is held open, and
	// one that stopped or never opened is dialed again once its wait is
	// over; a held stream is opened again, from the revision it holds, when
	// this Mac's pace moves, so the other Mac reads at the pace of whoever
	// reads it. A Mac gone from the records takes its slices with it.
	now := f.Clock.Now()
	pace := f.Pace()
	macs := f.Macs()
	f.mu.Lock()
	var start []string
	for _, mac := range macs {
		l := f.linkLocked(mac)
		if l.running && l.pace != pace {
			l.cancel()
			l.running = false
			l.retry = time.Time{}
		}
		if !l.running && !now.Before(l.retry) {
			start = append(start, mac)
		}
	}
	for mac := range f.held {
		if !slices.Contains(macs, mac) {
			delete(f.held, mac)
		}
	}
	var gone []*link
	for mac, l := range f.links {
		if slices.Contains(macs, mac) {
			continue
		}
		if l.running {
			l.cancel()
		}
		gone = append(gone, l)
		delete(f.links, mac)
		delete(f.refused, mac)
	}
	f.mu.Unlock()
	for _, l := range gone {
		f.mu.Lock()
		keys := slices.Collect(maps.Keys(l.keys))
		f.mu.Unlock()
		for _, k := range keys {
			f.drop(l, k)
		}
	}
	f.sweepAll()
	// invariant: no other Mac is dialed before This Mac's first reading of
	// itself, so every VM it has is known before another Mac's frame is
	// judged.
	if _, read := f.Store.Now().Slices[store.Of(store.FamilyMac, f.ThisMac)]; f.ThisMac != "" && !read {
		return
	}
	for _, mac := range start {
		f.open(ctx, mac, pace)
	}
}

func (f *Far) Warm(ctx context.Context) {
	// invariant: a stepped engine waits, once, for every other Mac's first
	// snapshot or its failure, each bound by the budget of an ask, so its
	// command's first frame reads what those Macs said.
	f.Tick(ctx)
	f.mu.Lock()
	var firsts []chan struct{}
	for _, l := range f.links {
		if l.running {
			firsts = append(firsts, l.first)
		}
	}
	f.mu.Unlock()
	bound, stop := context.WithTimeout(ctx, farBudget)
	defer stop()
	for _, first := range firsts {
		select {
		case <-first:
		case <-bound.Done():
			return
		}
	}
}

func (f *Far) open(ctx context.Context, mac string, pace Pace) {
	// invariant: another Mac's stream is answered by that Mac's engine,
	// never by the store the connection that opens it carries.
	ctx = enginecalls.WithoutState(ctx)
	if f.Following != nil {
		ctx = f.Following(ctx)
	}
	ctx, cancel := context.WithCancel(ctx)
	f.mu.Lock()
	l := f.linkLocked(mac)
	l.cancel, l.running, l.pace, l.heard = cancel, true, pace, f.Clock.Now()
	l.first = make(chan struct{})
	in := engine.StateIn{Keys: []string{string(store.Local)}, Hold: true, Since: l.since, Revision: engine.StateRevision, Pace: paceWord(pace)}
	first := l.first
	f.mu.Unlock()
	updates, err := call.Follow(ctx, f.Calls, machine.Ref{Name: mac}, enginecalls.StateWatch, in, nil)
	if err != nil {
		f.lost(mac, l, Why(err))
		close(first)
		return
	}
	go f.follow(ctx, mac, l, updates, sync.OnceFunc(func() { close(first) }))
	go f.watchdog(ctx, mac, l)
}

func paceWord(p Pace) string {
	if p == Attached {
		return engine.PaceAttached
	}
	return engine.PaceIdle
}

func (f *Far) follow(ctx context.Context, mac string, l *link, updates <-chan call.Update[engine.StateFrame], first func()) {
	defer first()
	why := store.WhyUnreachable
	for u := range updates {
		if u.Err != nil {
			why = Why(u.Err)
			break
		}
		fr := u.Value
		f.mu.Lock()
		l.heard = f.Clock.Now()
		f.mu.Unlock()
		switch fr.Event {
		case engine.StateOpened:
			if fr.Fit == nil || fr.Fit.Verdict != engine.Fits {
				f.lost(mac, l, store.WhyFarTooOld)
				return
			}
			f.mu.Lock()
			if l.since == nil || l.since.Epoch != fr.Epoch {
				l.since = &engine.StateSince{Epoch: fr.Epoch}
			}
			f.mu.Unlock()
		case engine.StateSnapshot, engine.StateChanged:
			f.copy(mac, l, fr)
			first()
		}
	}
	if ctx.Err() == nil {
		f.lost(mac, l, why)
	}
}

func (f *Far) copy(mac string, l *link, fr engine.StateFrame) {
	// invariant: a snapshot is the whole of what the other Mac exports: a
	// key it no longer names is dropped; a change names its keys gone.
	f.mu.Lock()
	if self := selfOf(mac, maps.Keys(fr.Slices)); self != "" {
		l.self = self
	}
	copied := renamed(mac, l.self, fr.Slices)
	gone := slices.Collect(maps.Keys(l.keys))
	if fr.Event == engine.StateChanged {
		gone = nil
	}
	var named []store.Key
	for _, k := range fr.Gone {
		named = append(named, rename(mac, l.self, store.Key(k)))
	}
	for k := range copied {
		gone = slices.DeleteFunc(gone, func(g store.Key) bool { return g == k })
		named = slices.DeleteFunc(named, func(g store.Key) bool { return g == k })
	}
	l.fails, l.retry = 0, time.Time{}
	delete(f.held, mac)
	if l.since != nil {
		l.since.Rev = fr.Rev
	}
	f.mu.Unlock()
	// invariant: the VMs a Mac says it has are judged before any key of a
	// VM, its own or another Mac's: a name two Macs now list goes from both.
	for i, k := range ownFirst(mac, copied) {
		f.apply(mac, l, k, copied[k])
		if i == 0 {
			f.sweepAll()
		}
	}
	for _, k := range gone {
		f.drop(l, k)
	}
	for _, k := range named {
		f.gone(mac, l, k)
	}
	f.sweepAll()
}

func (f *Far) sweepAll() {
	f.mu.Lock()
	links := maps.Clone(f.links)
	f.mu.Unlock()
	for _, mac := range slices.Sorted(maps.Keys(links)) {
		f.sweep(mac, links[mac])
	}
}

// value: a copy's keys in the order they are judged: the Mac's own mac:
// slice, which lists its VMs, before any key of a VM.
func ownFirst(mac string, copied map[store.Key]engine.SliceOut) []store.Key {
	own := store.Of(store.FamilyMac, mac)
	keys := slices.DeleteFunc(slices.Sorted(maps.Keys(copied)), func(k store.Key) bool { return k == own })
	if _, named := copied[own]; named {
		keys = slices.Insert(keys, 0, own)
	}
	return keys
}

func (f *Far) apply(mac string, l *link, k store.Key, sl engine.SliceOut) {
	// invariant: a link holds a key from the write that was admitted, never
	// from the frame that named it.
	f.writes.Lock()
	defer f.writes.Unlock()
	if !f.admits(mac, k) {
		return
	}
	f.mu.Lock()
	l.keys[k] = true
	f.mu.Unlock()
	readAt, _ := time.Parse(time.RFC3339, sl.ReadAt)
	if sl.Value != nil {
		v, err := decode(k.Family(), sl.Value)
		if err != nil {
			_ = f.Store.Fail(k, "unreadable")
			return
		}
		sent := v
		v, told := f.claims().own(mac, k, sent)
		for _, s := range told {
			f.tell(mac, s.id, s.said, s.why, s.with)
		}
		f.mu.Lock()
		delete(l.sent, k)
		if len(told) > 0 {
			l.sent[k] = sent
		}
		f.mu.Unlock()
		_ = f.Store.Put(store.Put{Key: k, Value: v, ReadAt: readAt})
	}
	switch {
	case sl.State == string(store.Fresh) && sl.Value == nil:
		if held, ok := f.Store.Now().Slices[k]; ok && held.State != store.Fresh && held.Value != nil {
			_ = f.Store.Put(store.Put{Key: k, Value: held.Value, ReadAt: readAt})
		}
	case sl.State != string(store.Fresh):
		_ = f.Store.Fail(k, sl.Why)
	}
}

func (f *Far) lost(mac string, l *link, why string) {
	// invariant: a Mac that stops pushing goes stale: every slice copied of
	// it keeps its last value, marked stale with why; one never heard is
	// unread with why, its own slice at least.
	f.mu.Lock()
	if !l.running {
		f.mu.Unlock()
		return
	}
	l.cancel()
	l.running = false
	l.retry = f.Clock.Now().Add(farWait(l.fails))
	l.fails++
	held := renamed(mac, selfOf(mac, maps.Keys(f.held[mac])), f.held[mac])
	delete(f.held, mac)
	f.mu.Unlock()
	for i, k := range ownFirst(mac, held) {
		f.apply(mac, l, k, held[k])
		if i == 0 {
			f.sweepAll()
		}
	}
	f.mu.Lock()
	keys := slices.Collect(maps.Keys(l.keys))
	f.mu.Unlock()
	if own := store.Of(store.FamilyMac, mac); !slices.Contains(keys, own) {
		keys = append(keys, own)
	}
	slices.Sort(keys)
	for _, k := range keys {
		f.fail(mac, k, why)
	}
	if f.Drop != nil {
		f.Drop(mac)
	}
}

// value: the name a Mac gives itself in the keys it sent: the name This Mac
// added it by when a mac: key carries it, else the first mac: key in order;
// "" when none is named.
func selfOf(mac string, keys iter.Seq[string]) string {
	self := ""
	for k := range keys {
		key := store.Key(k)
		if key.Family() != store.FamilyMac {
			continue
		}
		if key.Machine() == mac {
			return mac
		}
		if self == "" || key.Machine() < self {
			self = key.Machine()
		}
	}
	return self
}

func renamed(mac, self string, in map[string]engine.SliceOut) map[store.Key]engine.SliceOut {
	out := make(map[store.Key]engine.SliceOut, len(in))
	for k, sl := range in {
		if self != "" && self != mac && store.Key(k).Family().PerMachine() {
			sl.Value = relabel(sl.Value, self, mac)
		}
		out[rename(mac, self, store.Key(k))] = sl
	}
	return out
}

// invariant: in a per-machine slice another Mac exports, every value that
// is its engine's own name is the name This Mac added it by, wherever it
// sits; a sentence its engine wrote, and a tailnet's or a record's slice,
// are held as they came.
func relabel(raw json.RawMessage, self, mac string) json.RawMessage {
	if raw == nil {
		return nil
	}
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.UseNumber()
	var v any
	if dec.Decode(&v) != nil {
		return raw
	}
	out, err := json.Marshal(swap(v, self, mac))
	if err != nil {
		return raw
	}
	return out
}

func swap(v any, self, mac string) any {
	switch t := v.(type) {
	case string:
		if t == self {
			return mac
		}
	case []any:
		for i := range t {
			t[i] = swap(t[i], self, mac)
		}
	case map[string]any:
		for k := range t {
			t[k] = swap(t[k], self, mac)
		}
	}
	return v
}

func rename(mac, self string, k store.Key) store.Key {
	if self == "" || self == mac || !k.Family().PerMachine() || k.Machine() != self {
		return k
	}
	return store.Of(k.Family(), mac)
}

func (f *Far) watchdog(ctx context.Context, mac string, l *link) {
	for f.Clock.Sleep(ctx, farWatch) == nil {
		f.mu.Lock()
		silent := f.Clock.Now().Sub(l.heard) >= farSilent
		f.mu.Unlock()
		if silent {
			f.lost(mac, l, store.WhyUnreachable)
			return
		}
	}
}

func stamp(t time.Time) string {
	if t.IsZero() {
		return ""
	}
	return t.UTC().Format(time.RFC3339)
}

func decode(family store.Family, raw json.RawMessage) (any, error) {
	// invariant: a copied slice is held as the Go value its family's reader
	// puts, so a projection reads another Mac's slice as it reads This Mac's.
	switch family {
	case store.FamilyMac:
		return decodeAs[macView](raw)
	case store.FamilyPorts:
		return decodeAs[macPorts](raw)
	case store.FamilyOverview:
		return decodeAs[overviewKept](raw)
	case store.FamilyAwake:
		return decodeAs[awakeReport](raw)
	case store.FamilyActivity:
		return decodeAs[activityReport](raw)
	case store.FamilySignins:
		return decodeAs[signinsRead](raw)
	case store.FamilyActs:
		return decodeAs[actsKept](raw)
	case store.FamilyTailnet, store.FamilyRecords, store.FamilyVault, store.FamilyNode:
		return decodeAs[any](raw)
	}
	return nil, fmt.Errorf("no family %q", family)
}

func decodeAs[T any](raw json.RawMessage) (any, error) {
	var v T
	err := json.Unmarshal(raw, &v)
	return v, err
}
