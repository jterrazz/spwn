package process

import (
	"bufio"
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"maps"
	"net/netip"
	"slices"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	model "github.com/jterrazz/studio-station/apps/engine/machines"
	"github.com/jterrazz/studio-station/apps/engine/permissions"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/engine"
	"github.com/jterrazz/studio-station/apps/engine/machines/contract"
	"github.com/jterrazz/studio-station/apps/engine/ports"

	enginecalls "github.com/jterrazz/studio-station/apps/engine/engine/calls"
)

const (
	maxBackoff = 30 * time.Second
)

type vmState struct {
	name     string
	rec      model.VMRecord
	run      Run
	end      *model.RunEnd
	state    string
	detail   string
	reruns   []time.Time
	rerunAt  time.Time
	guest    string
	ip       string
	stopping bool
	client   Guest
	// value: closed once the session being dialed holds a client, or ends.
	up      chan struct{}
	cancel  context.CancelFunc
	in      Stream
	wmu     sync.Mutex
	keys    string
	lastErr string
	gen     int
	// value: the folders of its Mac its run shares, as its start read them;
	// read is false for a run this engine adopted, whose start it did not see.
	mounts []model.Mount
	read   bool
	// value: a server's restarts, when its run began, its health check as
	// last run and whether one runs now; whether its ssh connection opened.
	restarts model.Restarts
	bootAt   time.Time
	check    model.CheckStatus
	checking bool
	ssh      bool
	greeting bool
	greeted  chan struct{}
	// value: a server's last check runs; the restart it walks, nil when
	// none; its uptime record holds it down; it was marked since this
	// engine began.
	latency []model.LatencyPoint
	walk    *model.RestartWalk
	down    bool
	marked  bool
	// value: SPEC B5.5: why its record holds it down, and the last lines
	// its console kept then; empty once it is back.
	cause     string
	lastLines []string
	// value: SPEC B5.10: when its create made it ready.
	readyAt time.Time
	// value: how it stands with its file at the drift job's last reading;
	// a call of Options.Changes made it due again; a reading runs now.
	drift    *model.KeptDrift
	driftDue bool
	drifting bool
	// value: what refused its guest's last dial, until one connects or its
	// run ends.
	blocked model.GuestBlock
	// value: its session is inside a dial, a lockdown included; why the
	// engine stopped this run, its lockdown having failed, until the next.
	dialing  bool
	lockdown *model.LockdownFailure
	// value: this run is on its Mac's network; it owes its lockdown's
	// marker: its VM is asked onto that network, its image carries a
	// lockdown, and no dial has read the marker on this run; how many runs
	// this engine booted; this run was found running, not booted here.
	bridged bool
	owes    bool
	boots   int
	adopted bool
	// invariant: permit is the one thing that lets a VM whose image carries a
	// lockdown boot on its Mac's network: this engine read its marker on the
	// run behind the Mac that just ended, and ended that run itself. It lives
	// in this process alone and the next boot takes it, whatever that boot is.
	permit bool
	// value: the engine ends this run, read locked down behind its Mac, to
	// run it again on the Mac's network; why that could not be done.
	moving bool
	moved  error
	// value: why the engine stopped this run when its hypervisor did not
	// stop it: it still runs, and each tick stops it again.
	unstopped string
	// invariant: boot is held from the choice of a run's network to the run
	// being kept, so the engine's end sees every run on the Mac's network.
	boot sync.Mutex
}

// invariant: a VM's record changes under d.mu, as a tick reads the store
// again or a run's end writes its wish, and is reached through these three
// alone (rule vm-record-locked); its name is the one thing a session reads
// without the lock, so it is held apart, set once.
func (v *vmState) recordLocked() model.VMRecord { return v.rec }

func (d *Engine) record(v *vmState) model.VMRecord {
	d.mu.Lock()
	defer d.mu.Unlock()
	return v.rec
}

func (d *Engine) editRecord(v *vmState, edit func(*model.VMRecord)) model.VMRecord {
	d.mu.Lock()
	defer d.mu.Unlock()
	edit(&v.rec)
	return v.rec
}

// invariant: a stretch that runs code under d.mu holds it through locked,
// whose unlock is deferred, so a panic a boundary recovers leaves d.mu free.
func (d *Engine) locked(f func()) {
	d.mu.Lock()
	defer d.mu.Unlock()
	f()
}

// invariant: SPEC B5.10: the create that made a VM tells its engine once it
// is ready: the engine keeps when, and tells the owner.
func (d *Engine) ready(ctx context.Context, vm string) error {
	v, err := d.find(vm)
	if err != nil {
		return err
	}
	d.locked(func() { v.readyAt = d.h.Now().UTC() })
	d.tell(ctx, vm, engine.Told{Kind: engine.NoticeVMReady, Parts: []string{vm + " is ready on " + d.m.ThisMacLabel()}})
	return nil
}

// invariant: at start, a live run is ADOPTED (never touched); a dead one or none
// leaves the workspace stopped and kept, never started again (SP-4): one its
// record wants running ended with its Mac. A server whose wanted state is
// Running starts with its Mac's engine: it is always on.
func (d *Engine) adopt(ctx context.Context) {
	records, _ := d.m.Records()
	for _, r := range records {
		v := &vmState{name: r.Name, rec: r, state: engine.StateStopped, guest: engine.GuestAbsent}
		known, remembered := d.memory[r.Name]
		v.reruns, v.restarts, v.bootAt, v.check = known.Reruns, known.Restarts, known.BootAt, known.Check
		v.latency, v.walk, v.down = known.Latency, known.Restart, known.Down
		v.cause, v.lastLines, v.readyAt = known.Cause, known.LastLines, known.ReadyAt
		v.drift = known.Drift
		d.locked(func() {
			d.vms[r.Name] = v
			if len(known.LastHeard) > 0 {
				d.lastHeard[r.Name] = known.LastHeard
			}
		})
		run, live := d.hv.Adopt(ctx, r.Name)
		switch {
		case live:
			v.run, v.state = run, engine.StateRunning
			if remembered && known.State == engine.StateRunning {
				v.detail = known.Detail
			}
			if d.adoptLock(ctx, v) {
				d.connect(ctx, v)
			}
			continue
		case remembered && (known.State == engine.StateBroken || known.State == engine.StateStale || !known.RerunAt.IsZero() || known.Detail == model.PoweredOffInside):
			v.state, v.detail, v.rerunAt = known.State, known.Detail, known.RerunAt
			continue
		}
		// invariant: a hypervisor that does not answer leaves each VM as the
		// engine last knew it, and boots none: its silence is not a VM down.
		running, err := d.m.EngineRunning(ctx, r.Name)
		switch {
		case err != nil:
			if remembered {
				v.state, v.detail = known.State, known.Detail
			}
			d.logf(r.Name, "adopt: "+err.Error())
			continue
		case running:
			v.state = engine.StateRunning
			d.adoptUnheld(ctx, v)
			continue
		}
		switch model.Converge(r.Lifetime, r.Want == model.WantRunning, false) {
		case model.Boot:
			_ = d.start(ctx, v)
		case model.EndedWithItsMac:
			v.detail = endedWithItsMac
		case model.Adopt, model.Stay:
		}
	}
}

func (d *Engine) find(vm string) (*vmState, error) {
	d.mu.Lock()
	v, ok := d.vms[vm]
	d.mu.Unlock()
	if ok {
		return v, nil
	}
	records, _ := d.m.Records()
	for _, r := range records {
		if r.Name != vm {
			continue
		}
		v := &vmState{name: r.Name, rec: r, state: engine.StateStopped, guest: engine.GuestAbsent}
		d.locked(func() {
			if held, ok := d.vms[vm]; ok {
				v = held
			} else {
				d.vms[vm] = v
			}
		})
		return v, nil
	}
	return nil, fault(enginecalls.UnknownVM, "unknown VM \""+vm+"\"", "station machines")
}

func (d *Engine) start(ctx context.Context, v *vmState) error {
	name := v.name
	if records, err := d.m.Records(); err == nil {
		for _, r := range records {
			if r.Name == name {
				d.editRecord(v, func(rec *model.VMRecord) { *rec = r })
			}
		}
	}
	var read model.MountsRead
	if d.o.Mounts != nil {
		r, err := d.o.Mounts(ctx, name)
		if err != nil {
			return err
		}
		read = r
	}
	mounts := read.Mounts
	if read.Why != "" {
		d.logf(name+" mounts", read.Why)
	}
	d.refreshSelf(ctx)
	d.renderEnv(ctx, v)
	v.boot.Lock()
	defer v.boot.Unlock()
	on, owes, err := d.bootNetwork(ctx, v)
	if err != nil {
		return err
	}
	run, err := d.hv.Boot(ctx, name, on, mounts)
	if err != nil {
		return err
	}
	d.keepMounts(v, mounts)
	d.locked(func() {
		v.run, v.end, v.state, v.detail, v.stopping, v.mounts, v.read = run, nil, engine.StateRunning, read.Why, false, mounts, true
		v.lockdown, v.moved, v.unstopped, v.adopted = nil, nil, "", false
		v.bridged, v.owes, v.boots = on.Bridged, owes, v.boots+1
		v.bootAt, v.check = d.h.Now(), model.CheckStatus{}
		if v.recordLocked().Lifetime == model.AlwaysOn && v.down && v.walk == nil {
			v.walk = &model.RestartWalk{Step: 1, At: v.bootAt}
		}
	})
	d.connect(ctx, v)
	return nil
}

// invariant: a VM whose image carries a lockdown boots on its Mac's network
// on one thing only, the permit of the run behind the Mac that just ended;
// nothing kept from an earlier start, and nothing on disk, grants it. So
// every start of such a VM asked onto that network runs behind its Mac
// first. The permit is taken by whatever boot comes next. A VM asked there
// whose image cannot be read is not booted; one whose image carries no
// lockdown boots there at once. owes says the run must have its marker
// read by a dial, behind the Mac and again on the network.
func (d *Engine) bootNetwork(ctx context.Context, v *vmState) (on model.Network, owes bool, err error) {
	var permit, ending bool
	d.locked(func() { permit, v.permit, ending = v.permit, false, d.ending })
	if d.record(v).Network != model.Bridged {
		return model.Network{}, false, nil
	}
	if ending {
		return model.Network{}, false, errors.New(v.name + " is not run on your network while its engine ends")
	}
	owed, err := d.m.OwesLockdown(ctx, v.name)
	if err != nil {
		return model.Network{}, false, errors.New(v.name + " is asked onto your network and its lockdown cannot be read, so it is not run: " + err.Error())
	}
	if !owed {
		return model.Network{Bridged: true}, false, nil
	}
	return model.Network{Bridged: permit}, true, nil
}

// value: how long the engine's start gives the read of a run it found on
// its Mac's network, and its end the stops of the runs still unread there.
const (
	adoptRead  = 15 * time.Second
	unreadStop = 30 * time.Second
)

// invariant: a run this engine did not boot holds no permit. One whose VM
// is asked onto its Mac's network and whose image carries a lockdown is
// taken to be on that network and read at once, by station's key alone:
// met unlocked it is stopped, read locked down it is kept, and one the read
// does not reach owes its marker within lockWait like a run booted here. A
// VM whose image carries no lockdown, or cannot be read, is left as found.
func (d *Engine) adoptLock(ctx context.Context, v *vmState) bool {
	if d.record(v).Network != model.Bridged {
		return true
	}
	owed, err := d.m.OwesLockdown(ctx, v.name)
	if err != nil {
		d.logf(v.name+" guest", "found running on your network, its lockdown is not read: "+err.Error())
	}
	d.locked(func() { v.bridged, v.owes, v.adopted = true, owed, true })
	if !owed {
		return true
	}
	ctx, cancel := context.WithTimeout(ctx, adoptRead)
	defer cancel()
	on := model.Network{Bridged: true}
	addr, err := d.hv.Address(ctx, v.name, on, 5*time.Second)
	if err != nil {
		return true
	}
	at, err := netip.ParseAddrPort(joinPort(addr.String(), d.o.GuestPort))
	if err != nil {
		return true
	}
	client, locked, err := d.guests.Dial(ctx, v.name, at, on)
	var lockdown *contract.LockdownError
	if errors.As(err, &lockdown) && lockdown.Unlocked {
		d.cut(ctx, v, lockdown.Cause, lockdown.Gone)
		return false
	}
	if err != nil {
		return true
	}
	_ = client.Close()
	if !locked {
		d.cut(ctx, v, unmarked, false)
		return false
	}
	d.locked(func() { v.owes = false })
	return true
}

const unmarked = "the dial that reached it read no marker of its lockdown"

// invariant: a VM its hypervisor says is running while it hands the engine
// no run cannot be dialed by a session, so its marker cannot be read: asked
// onto its Mac's network with an image that carries a lockdown, it is
// stopped at once.
func (d *Engine) adoptUnheld(ctx context.Context, v *vmState) {
	if d.record(v).Network != model.Bridged {
		return
	}
	if owed, err := d.m.OwesLockdown(ctx, v.name); err != nil || !owed {
		return
	}
	d.locked(func() { v.bridged, v.owes, v.adopted = true, true, true })
	d.cut(ctx, v, "it was found running on your network with no run this Mac holds, so its lockdown cannot be read", false)
}

// value: how many times a cut asks the hypervisor before it says the VM
// could not be stopped.
const cutTries = 3

// invariant: cut ends a run the hard way, with no word to its guest, keeps
// the wish stopped and why with the VM: for a guest that may be reachable
// unlocked, which no graceful wait is spent on. A VM is said stopped only
// once its hypervisor says so: a stop that fails is asked again, and a VM
// still running after cutTries stays Running, says it could not be stopped,
// and is cut again at each tick.
func (d *Engine) cut(ctx context.Context, v *vmState, cause string, gone bool) bool {
	ctx = context.WithoutCancel(ctx)
	d.locked(func() {
		v.lockdown = &model.LockdownFailure{Cause: cause, Gone: gone}
		v.stopping = true
	})
	d.logf(v.name+" guest", "it is stopped: "+cause)
	if err := d.m.Save(d.editRecord(v, func(rec *model.VMRecord) { rec.Want = model.WantStopped })); err != nil {
		d.logf(v.name+" guest", "its wanted state after the stop: "+err.Error())
	}
	var err error
	for range cutTries {
		if err = d.hv.Shutdown(ctx, v.name, 0); err == nil {
			var still bool
			if still, err = d.m.EngineRunning(ctx, v.name); err == nil && still {
				err = errors.New("its hypervisor still runs it")
			}
		}
		if err == nil {
			break
		}
	}
	d.disconnect(v)
	if err != nil {
		said := "could not be stopped (" + err.Error() + "), and it was to be: " + cause
		d.logf(v.name+" guest", said)
		d.locked(func() { v.stopping, v.unstopped = false, cause })
		d.setState(v, engine.StateRunning, said)
		return false
	}
	d.cutDone(ctx, v)
	return true
}

func (d *Engine) cutDone(ctx context.Context, v *vmState) {
	d.locked(func() { v.run, v.end, v.stopping, v.unstopped = nil, nil, false, "" })
	d.vmStopped(ctx, v.name)
	d.setState(v, engine.StateStopped, "")
}

// invariant: a VM that could not be stopped is asked of its hypervisor
// before it is stopped again: one found stopped since (by hand, or by a
// stop that ended late) is recorded stopped and asked no more, whatever a
// stop of a stopped VM would answer.
func (d *Engine) cutAgain(ctx context.Context) {
	var again []*vmState
	d.locked(func() {
		for _, v := range d.vms {
			if v.unstopped != "" {
				again = append(again, v)
			}
		}
	})
	for _, v := range again {
		if running, err := d.m.EngineRunning(ctx, v.name); err == nil && !running {
			d.disconnect(v)
			d.cutDone(context.WithoutCancel(ctx), v)
			continue
		}
		var cause string
		d.locked(func() { cause = v.unstopped })
		d.cut(ctx, v, cause, false)
	}
}

// invariant: when the engine ends, no run is left on its Mac's network with
// its marker unread: each is stopped, on a context the end does not cancel,
// and no boot onto that network begins after. A run read there stays up.
func (d *Engine) stopUnread() {
	var vms []*vmState
	d.locked(func() {
		d.ending = true
		for _, v := range d.vms {
			vms = append(vms, v)
		}
	})
	slices.SortFunc(vms, func(a, b *vmState) int { return cmp.Compare(a.name, b.name) })
	ctx := context.Background()
	if d.life != nil {
		ctx = context.WithoutCancel(d.life)
	}
	ctx, cancel := context.WithTimeout(ctx, unreadStop)
	defer cancel()
	for _, v := range vms {
		v.boot.Lock()
		var unread bool
		d.locked(func() { unread = v.state == engine.StateRunning && v.bridged && v.owes })
		if unread {
			d.cut(ctx, v, "its engine ended before a dial read its lockdown on your network", false)
		}
		v.boot.Unlock()
	}
}

// invariant: a run's record keeps the folders its start shared, so a
// later start whose Machinefile cannot be read shares them again.
func (d *Engine) keepMounts(v *vmState, mounts []model.Mount) {
	changed := false
	rec := d.editRecord(v, func(rec *model.VMRecord) {
		if !slices.Equal(rec.Mounts, mounts) {
			rec.Mounts, changed = slices.Clone(mounts), true
		}
	})
	if changed {
		_ = d.m.Save(rec)
	}
}

func (d *Engine) tick(ctx context.Context) {
	d.cutAgain(ctx)
	records, _ := d.m.Records()
	known := map[string]bool{}
	for _, r := range records {
		known[r.Name] = true
		v, _ := d.find(r.Name)
		d.editRecord(v, func(rec *model.VMRecord) { *rec = r })
		var ended, later bool
		d.locked(func() {
			ended = v.run != nil && !v.stopping && v.over()
			later = !v.rerunAt.IsZero() && !d.h.Now().Before(v.rerunAt)
		})
		if ended {
			d.ended(ctx, v)
		}
		if later {
			d.mu.Lock()
			v.rerunAt = time.Time{}
			d.mu.Unlock()
			_ = d.start(ctx, v)
		}
		d.keep(ctx, v)
		d.walk(ctx, v)
		d.rehello(v)
	}
	d.locked(func() {
		for name, v := range d.vms {
			if !known[name] && !v.stopping {
				if v.cancel != nil {
					v.cancel()
				}
				delete(d.vms, name)
			}
		}
	})
	d.tickShares(ctx)
}

func (d *Engine) ended(ctx context.Context, v *vmState) {
	name := v.name
	end := unread
	var now time.Time
	var act model.Action
	var up time.Duration
	d.locked(func() {
		if v.end != nil {
			end = *v.end
		}
		now = d.h.Now()
		var reruns []time.Time
		act, reruns = model.AfterRun(v.recordLocked().Lifetime, end, v.reruns, now)
		v.reruns, v.run, v.end = reruns, nil, nil
		up = now.Sub(v.bootAt)
	})
	d.disconnect(v)
	d.vmStopped(ctx, name)
	switch act {
	case model.ActRestart, model.ActRerun:
		d.wentDown(ctx, v, model.DownCause(end), end.LastLines, true, now)
	case model.ActPoweredOff, model.ActBroken, model.ActStale:
		d.wentDown(ctx, v, model.DownCause(end), end.LastLines, false, now)
	case model.ActDelete, model.ActStopped:
	}
	switch act {
	case model.ActRestart:
		d.restartLater(ctx, v, up, now)
	case model.ActPoweredOff:
		_ = d.m.Save(d.editRecord(v, func(rec *model.VMRecord) { rec.Want = model.WantStopped }))
		d.setState(v, engine.StateStopped, model.PoweredOffInside)
		d.tell(ctx, name, engine.PoweredOff(name))
	case model.ActRerun:
		if d.record(v).Lifetime == model.AlwaysOn {
			d.locked(func() { v.restarts = v.restarts.Rebooted(now) })
		}
		_ = d.start(ctx, v)
	case model.ActDelete:
		if _, err := d.m.Remove(ctx, name); err != nil {
			d.logf(name, "delete: "+err.Error())
			d.setState(v, engine.StateStopped, "")
			return
		}
		d.releaseVM(ctx, name)
		d.forgetGrants(ctx, name)
		d.forget(name)
	case model.ActStopped:
		_ = d.m.Save(d.editRecord(v, func(rec *model.VMRecord) { rec.Want = model.WantStopped }))
		d.setState(v, engine.StateStopped, "")
	case model.ActBroken:
		d.setState(v, engine.StateBroken, model.BrokenDetail())
	case model.ActStale:
		d.setState(v, engine.StateStale, "the run ended with exit "+strconv.Itoa(end.ExitCode))
	}
}

func (d *Engine) setState(v *vmState, state, detail string) {
	d.mu.Lock()
	v.state, v.detail = state, detail
	d.mu.Unlock()
}

func (d *Engine) forget(name string) {
	d.locked(func() {
		if v, ok := d.vms[name]; ok && v.cancel != nil {
			v.cancel()
		}
		delete(d.vms, name)
		delete(d.lastHeard, name)
	})
}

func (d *Engine) vmViews() []engine.VMView {
	d.mu.Lock()
	defer d.mu.Unlock()
	out := make([]engine.VMView, 0, len(d.vms))
	for name, v := range d.vms {
		view := engine.VMView{
			Name: name, State: v.state, RunPID: v.runPID(), Holder: v.holder(), Guest: v.guest, IP: v.ip, Detail: v.detail, SSH: v.ssh, Restarts: v.restarts, Check: v.check,
			Latency: v.latency, Restart: v.walk, Cause: v.cause, LastLines: v.lastLines, ReadyAt: v.readyAt,
			Drift: v.keptDriftLocked(), Blocked: v.blocked, Lockdown: v.lockdown,
		}
		if v.guest != engine.GuestConnected {
			view.GuestError = v.lastErr
		}
		if v.state == engine.StateRunning {
			view.BootAt = v.bootAt
		}
		out = append(out, view)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Name < out[j].Name })
	return out
}

const endedWithItsMac = "ended with its Mac"

func (d *Engine) opRun(ctx context.Context, vm string) error {
	v, err := d.find(vm)
	if err != nil {
		return err
	}
	if d.runs(v) {
		return nil
	}
	return d.start(ctx, v)
}

// invariant: run answers once the guest is connected (it has written the VM's
// keys block and services.env), or when the run ended first (its end is the
// supervision's, or its failed lockdown's, which it answers, told to be
// deleted when no start can run that lockdown again), else
// guest_timeout after guestReady. A greeting the guest is in is waited for
// before the guest is judged, each once, so how long a greeting takes moves
// no poll; a dial in progress past guestReady, a lockdown, up to dialWait
// more. A run that owes its lockdown's marker is waited for as a dial is:
// its session stops it at lockWait, and that stop is what is answered. A
// run the engine ends to run it again on its Mac's network is not an end:
// the run that follows is waited for from its own boot, and a boot of it
// that was refused is answered as the start's own error.
func (d *Engine) awaitGuest(ctx context.Context, vm string) error {
	v, err := d.find(vm)
	if err != nil {
		return err
	}
	var heard <-chan struct{}
	boots := -1
	for waited := time.Duration(0); waited < guestReady || d.held(v) && waited < guestReady+dialWait; waited += pollEvery {
		if greeting := d.greetingOf(v); greeting != nil && greeting != heard {
			heard = greeting
			if err := d.h.Await(ctx, greeting, pollEvery); err != nil {
				return err
			}
		}
		var connected, ended, moving bool
		var lockdown *model.LockdownFailure
		var moved error
		var booted int
		var unstopped, detail string
		d.locked(func() {
			connected, ended, lockdown = v.guest == engine.GuestConnected, v.over(), v.lockdown
			moving, moved, booted = v.moving, v.moved, v.boots
			unstopped, detail = v.unstopped, v.detail
		})
		if unstopped != "" {
			return fault(enginecalls.GuestAbsent, vm+" "+detail, "station machines stop "+vm)
		}
		if booted != boots {
			if boots >= 0 {
				waited = 0
			}
			boots = booted
		}
		if moving {
			if err := d.h.Sleep(ctx, pollEvery); err != nil {
				return err
			}
			continue
		}
		if moved != nil {
			return moved
		}
		if lockdown != nil && ended {
			hint := "station machines " + vm
			if lockdown.Gone {
				hint = "station machines delete " + vm + ", then make it again"
			}
			return fault(enginecalls.GuestAbsent, vm+"'s lockdown failed: "+lockdown.Cause, hint)
		}
		if connected || ended {
			return nil
		}
		if err := d.h.Sleep(ctx, pollEvery); err != nil {
			return err
		}
	}
	var blocked model.GuestBlock
	d.locked(func() { blocked = v.blocked })
	if blocked == model.LocalNetworkBlock {
		mac := d.m.ThisMacName()
		bundled := model.InBundle(d.o.Executable)
		return fault(enginecalls.LocalNetwork, permissions.NotApproved(permissions.LocalNetwork, mac, bundled), permissions.Gesture(permissions.LocalNetwork, mac, bundled))
	}
	return fault(enginecalls.GuestTimeout, vm+"'s guest did not connect in "+strconv.Itoa(int(guestReady.Seconds()))+" s", "station machines "+vm)
}

func (d *Engine) opStart(ctx context.Context, vm string) error {
	v, err := d.find(vm)
	if err != nil {
		return err
	}
	d.mu.Lock()
	v.reruns, v.rerunAt = nil, time.Time{}
	v.restarts.Recent, v.restarts.Streak, v.restarts.Looping = nil, 0, false
	d.mu.Unlock()
	if err := d.opRun(ctx, vm); err != nil {
		return err
	}
	return d.m.Save(d.editRecord(v, func(rec *model.VMRecord) { rec.Want = model.WantRunning }))
}

// invariant: a graceful stop is the guest's own poweroff, by its system's line,
// sent on the VM's one ssh connection (the NAT ssh when it is down), then the
// wait; a line it cannot send goes straight to the hard stop, and so does one
// it refuses, unless it says it is going down already or drops the connection
// before it says; the run's end is the daemon's own, so it is never read as a
// reboot.
func (d *Engine) opStop(ctx context.Context, vm string, want bool) error {
	v, err := d.find(vm)
	if err != nil {
		return err
	}
	return d.halt(ctx, v, want)
}

// invariant: halt ends a VM's run and keeps its disk; want also keeps the
// wish stopped, so a persistent VM stays stopped when the engine starts
// again. A wish that cannot be saved stops the VM all the same, its save's
// error answered.
func (d *Engine) halt(ctx context.Context, v *vmState, want bool) error {
	var saved error
	if want {
		saved = d.m.Save(d.editRecord(v, func(rec *model.VMRecord) { rec.Want = model.WantStopped }))
	}
	return errors.Join(d.endRun(ctx, v), saved)
}

func (d *Engine) endRun(ctx context.Context, v *vmState) error { return d.endRunBy(ctx, v, nil) }

// value: endRun, its poweroff sent over by when the VM holds no connection
// of its own yet.
func (d *Engine) endRunBy(ctx context.Context, v *vmState, by Guest) error {
	vm := v.name
	var run Run
	var client Guest
	d.locked(func() {
		v.stopping = true
		run, client = v.run, v.client
		if client == nil {
			client = by
		}
	})
	defer d.locked(func() { v.stopping = false })
	if run == nil {
		running, err := d.m.EngineRunning(ctx, vm)
		if err != nil {
			return err
		}
		if !running {
			d.disconnect(v)
			d.setState(v, engine.StateStopped, "")
			return nil
		}
	}
	sent := false
	if client != nil {
		sent = d.poweroff(ctx, vm, client)
	}
	if !sent {
		if run == nil {
			if err := d.m.PowerOff(ctx, vm); err != nil {
				return err
			}
		} else {
			go func() { _ = d.m.PowerOff(context.WithoutCancel(ctx), vm) }()
		}
	}
	for waited := time.Duration(0); d.runs(v) && waited < stopWait; waited += pollEvery {
		if err := d.h.Sleep(ctx, pollEvery); err != nil {
			return err
		}
	}
	if d.runs(v) {
		_ = d.hv.Shutdown(ctx, vm, hardWait)
	}
	d.locked(func() { v.run, v.end = nil, nil })
	d.disconnect(v)
	d.vmStopped(ctx, vm)
	d.setState(v, engine.StateStopped, "")
	return nil
}

func (d *Engine) poweroff(ctx context.Context, vm string, client Guest) bool {
	kind := catalog.Linux
	if d.o.KindOf != nil {
		kind = d.o.KindOf(ctx, vm)
	}
	ran, err := client.Exec(ctx, catalog.PoweroffLine(kind), "")
	if err != nil {
		return false
	}
	if ran.Code == 0 {
		return true
	}
	down := catalog.GoingDownLine(kind)
	if down == "" {
		return false
	}
	ran, err = client.Exec(ctx, down, "")
	return err != nil || ran.Code == 0
}

func (d *Engine) opDelete(ctx context.Context, vm string) error {
	v, err := d.find(vm)
	if err != nil {
		return err
	}
	d.mu.Lock()
	v.stopping = true
	d.mu.Unlock()
	d.vmStopped(ctx, vm)
	d.releaseVM(ctx, vm)
	d.forgetGrants(ctx, vm)
	_, err = d.m.Remove(ctx, vm)
	d.forget(vm)
	return err
}

func (d *Engine) connect(ctx context.Context, v *vmState) {
	gctx, gen, ok := d.connectLocked(ctx, v)
	if !ok {
		return
	}
	go d.session(gctx, v, gen, d.h.Now())
}

func (d *Engine) connectLocked(ctx context.Context, v *vmState) (context.Context, int, bool) {
	d.mu.Lock()
	defer d.mu.Unlock()
	if v.cancel != nil {
		return nil, 0, false
	}
	if d.life != nil {
		ctx = d.life
	}
	gctx, cancel := context.WithCancel(ctx)
	v.gen++
	v.cancel, v.guest, v.up = cancel, engine.GuestConnecting, make(chan struct{})
	gen := v.gen
	d.greetLocked(v)
	return gctx, gen, true
}

// invariant: a run that ended takes its guest session with it, so the next
// run's guest is awaited afresh: a stopped VM's ssh connection may outlive it,
// and a session it kept would answer for the new run before its sshd is up.
func (d *Engine) disconnect(v *vmState) {
	d.mu.Lock()
	defer d.mu.Unlock()
	if v.cancel != nil {
		v.cancel()
	}
	v.gen++
	v.cancel, v.guest, v.client, v.in, v.ssh, v.blocked = nil, engine.GuestAbsent, nil, nil, false, ""
	v.release()
	d.greetedLocked(v)
}

func (v *vmState) release() {
	if v.up != nil {
		close(v.up)
		v.up = nil
	}
}

func (d *Engine) current(v *vmState, gen int) bool {
	d.mu.Lock()
	defer d.mu.Unlock()
	return v.gen == gen
}

func (d *Engine) alive(v *vmState) bool {
	d.mu.Lock()
	defer d.mu.Unlock()
	return v.run != nil && !v.stopping && !v.over()
}

func (d *Engine) session(ctx context.Context, v *vmState, gen int, began time.Time) {
	defer d.locked(func() {
		if v.gen == gen {
			v.cancel, v.guest, v.client, v.in, v.blocked = nil, engine.GuestAbsent, nil, nil, ""
			v.release()
			d.greetedLocked(v)
		}
	})
	backoff := time.Second
	for d.alive(v) {
		d.locked(func() {
			if v.gen == gen {
				d.greetLocked(v)
			}
		})
		d.guestOnce(ctx, v, gen)
		d.greetedBy(v, gen)
		if !d.current(v, gen) || ctx.Err() != nil {
			return
		}
		d.vmStopped(ctx, v.name)
		wait := backoff
		if d.owing(v) {
			// invariant: a run that owes its lockdown's marker is not left
			// up unread: past lockWait with no dial that read it (no
			// address, no answer, a refusal), it is stopped with that cause.
			// Without this a guest nobody can dial keeps its image's login
			// open for as long as it runs.
			left := lockWait - d.h.Now().Sub(began)
			if left <= 0 {
				d.unread(ctx, v, gen)
				return
			}
			wait = min(wait, left)
		}
		if ctx.Err() != nil || d.h.Sleep(ctx, wait) != nil {
			return
		}
		if backoff *= 2; backoff > maxBackoff {
			backoff = maxBackoff
		}
	}
}

func (d *Engine) attachLocked(ctx context.Context, v *vmState, gen int, client Guest, ip string) (Session, bool, error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	if v.gen != gen {
		return nil, false, nil
	}
	session, err := client.Attach(ctx, engine.GuestSession)
	if err != nil {
		return nil, true, err
	}
	v.client, v.ip, v.in, v.guest, v.ssh = client, ip, session, engine.GuestConnecting, true
	v.release()
	return session, true, nil
}

func (d *Engine) guestOnce(ctx context.Context, v *vmState, gen int) {
	name := v.name
	var on model.Network
	d.locked(func() { on.Bridged = v.bridged })
	addr, err := d.hv.Address(ctx, name, on, 5*time.Second)
	if err != nil {
		d.guestFailed(ctx, v, "no ip: "+err.Error())
		return
	}
	ip := addr.String()
	d.mu.Lock()
	if v.gen == gen {
		v.ip = ip
	}
	d.mu.Unlock()
	at, err := netip.ParseAddrPort(joinPort(ip, d.o.GuestPort))
	if err != nil {
		d.guestFailed(ctx, v, err.Error())
		return
	}
	d.mu.Lock()
	v.dialing = true
	d.mu.Unlock()
	client, locked, err := d.guests.Dial(ctx, name, at, on)
	d.mu.Lock()
	v.dialing = false
	d.mu.Unlock()
	var lockdown *contract.LockdownError
	if errors.As(err, &lockdown) {
		if !lockdown.Unlocked {
			d.lockdownFailed(ctx, v, gen, lockdown)
			return
		}
		if ctx.Err() == nil && d.current(v, gen) {
			d.cut(ctx, v, lockdown.Cause, lockdown.Gone)
		}
		return
	}
	if err != nil {
		d.guestFailed(ctx, v, err.Error())
		d.blockedBy(ctx, v, gen, err)
		return
	}
	defer func() { _ = client.Close() }()
	if !d.keepLock(ctx, v, gen, client, locked) {
		return
	}
	d.blockedBy(ctx, v, gen, nil)
	d.mountFolders(ctx, v, client)
	session, current, err := d.attachLocked(ctx, v, gen, client, ip)
	if !current {
		return
	}
	if err != nil {
		d.guestFailed(ctx, v, err.Error())
		return
	}
	d.hello(v)
	scanner := bufio.NewScanner(session)
	scanner.Buffer(make([]byte, 64*1024), 1024*1024)
	for scanner.Scan() {
		d.fromSession(ctx, v, gen, scanner.Bytes())
	}
	_ = session.Close()
}

// value: how long the guest's mounts take to follow its run's.
const mountWait = 60 * time.Second

// invariant: at each connection to a run this engine started of a VM made
// from a Machinefile, before the connection is handed to any caller, the
// guest's mounts are brought to the ones the run shares (model.MountLine):
// a mount the Machinefile dropped since leaves its /etc/fstab and is
// unmounted, one it added or changed is mounted, so a caller never meets
// the last run's. A run the engine adopted keeps what its start mounted.
// A guest that could not follow says why in daemon.log and connects all
// the same.
func (d *Engine) mountFolders(ctx context.Context, v *vmState, client Guest) {
	d.mu.Lock()
	mounts, read, template := v.mounts, v.read, v.recordLocked().Template
	d.mu.Unlock()
	if d.o.Mounts == nil || !read || template == "" {
		return
	}
	ctx, cancel := context.WithTimeout(ctx, mountWait)
	defer cancel()
	line, script := model.MountLine(mounts)
	ran, err := client.Exec(ctx, line, script)
	switch {
	case err != nil:
		d.logf(v.name+" mounts", err.Error())
	case ran.Code != 0:
		d.logf(v.name+" mounts", "exited "+strconv.Itoa(ran.Code)+": "+strings.TrimSpace(ran.Stderr))
	}
}

func (d *Engine) held(v *vmState) bool {
	d.mu.Lock()
	defer d.mu.Unlock()
	return v.dialing || v.moving || v.owes
}

func (d *Engine) owing(v *vmState) bool {
	d.mu.Lock()
	defer d.mu.Unlock()
	return v.owes
}

// invariant: a run that owes its marker is used only once a dial by
// station's key read it (locked): one whose dial read none is stopped. Read
// behind its Mac, the run is moved onto the Mac's network; read on that
// network, it owes no more. False says the connection is not to be used.
func (d *Engine) keepLock(ctx context.Context, v *vmState, gen int, client Guest, locked bool) bool {
	var owes, bridged bool
	d.locked(func() { owes, bridged = v.owes, v.bridged })
	if !owes {
		return true
	}
	if ctx.Err() != nil || !d.current(v, gen) {
		return false
	}
	if !locked {
		d.cut(ctx, v, unmarked, false)
		return false
	}
	if bridged {
		d.locked(func() { v.owes = false })
		return true
	}
	d.move(ctx, v, client)
	return false
}

// invariant: a run's network is fixed at its boot, so a VM read locked down
// behind its Mac reaches the Mac's network by a stop and a second boot,
// never by a change to a run: the first run never had the network. The
// permit of that second boot is given only once the hypervisor says the
// first run is over, so the guest that boots is the one that was read, and
// it never outlives this move: a second boot refused before it took the
// permit (its shared folders not read) leaves none for a later start.
func (d *Engine) move(ctx context.Context, v *vmState, client Guest) {
	ctx = context.WithoutCancel(ctx)
	d.locked(func() { v.moving, v.moved = true, nil })
	defer d.locked(func() { v.moving, v.permit = false, false })
	d.logf(v.name+" guest", "its lockdown is read: it is run again, on this Mac's network")
	err := d.endRunBy(ctx, v, client)
	if err == nil {
		var still bool
		if still, err = d.m.EngineRunning(ctx, v.name); err == nil && still {
			err = errors.New("its hypervisor still runs it behind this Mac")
		}
	}
	if err == nil {
		d.locked(func() { v.permit = true })
		err = d.start(ctx, v)
	}
	if err != nil {
		d.logf(v.name+" guest", "the run on this Mac's network: "+err.Error())
		d.locked(func() { v.moved = err })
	}
}

func (d *Engine) unread(ctx context.Context, v *vmState, gen int) {
	if ctx.Err() != nil || !d.current(v, gen) {
		return
	}
	var why string
	var adopted bool
	d.locked(func() { why, adopted = v.lastErr, v.adopted })
	cause := "no dial read its lockdown in " + strconv.Itoa(int(lockWait.Seconds())) + " s: " + cmp.Or(why, "its guest did not answer")
	if adopted {
		cause = "it was found running, asked onto your network, and " + cause + " (it may have been running behind this Mac when its engine ended)"
	}
	d.cut(ctx, v, cause, false)
}

// invariant: a VM whose lockdown failed is stopped at once, its wish kept
// stopped, and its session dials no more: a guest left half locked down
// never stays up to be reached, and its lockdown runs once per start. Why
// stays with the VM until its next run.
func (d *Engine) lockdownFailed(ctx context.Context, v *vmState, gen int, failed *contract.LockdownError) {
	if ctx.Err() != nil || !d.current(v, gen) {
		return
	}
	d.mu.Lock()
	v.lockdown = &model.LockdownFailure{Cause: failed.Cause, Gone: failed.Gone}
	d.mu.Unlock()
	d.logf(v.name+" guest", "its lockdown failed, so it is stopped: "+failed.Cause)
	if err := d.halt(context.WithoutCancel(ctx), v, true); err != nil {
		d.logf(v.name+" guest", "the stop after its failed lockdown: "+err.Error())
	}
}

// invariant: why a guest does not connect reaches daemon.log once per new
// reason, so a guest stuck connecting is never a silent log.
func (d *Engine) guestFailed(ctx context.Context, v *vmState, reason string) {
	if ctx.Err() != nil {
		return
	}
	d.mu.Lock()
	repeated := v.lastErr == reason
	v.lastErr, v.guest, v.ssh = reason, engine.GuestAbsent, false
	d.mu.Unlock()
	if !repeated {
		d.logf(v.name+" guest", reason)
	}
}

// invariant: a VM is blocked by its Mac's Local Network, or by its Mac's
// refused VM user, from the dial that was refused so until one that is
// not, read in this run's session only. A dial with no route is the
// Local Network's block only when the Mac's permission, read again now,
// says it has not approved; the errno alone says nothing of why.
func (d *Engine) blockedBy(ctx context.Context, v *vmState, gen int, err error) {
	noRoute := errors.As(err, new(*contract.NoRouteError))
	if noRoute {
		d.readLocalNetwork(ctx)
	}
	d.mu.Lock()
	defer d.mu.Unlock()
	if v.gen != gen {
		return
	}
	v.blocked = ""
	switch {
	case noRoute && d.permissions[permissions.LocalNetwork].Missing():
		v.blocked = model.LocalNetworkBlock
	case errors.As(err, new(*model.BadVMUserError)):
		v.blocked = model.VMUserBlock
	}
}

func (d *Engine) write(v *vmState, msg any) bool {
	data, err := json.Marshal(msg)
	if err != nil {
		return false
	}
	v.wmu.Lock()
	defer v.wmu.Unlock()
	d.mu.Lock()
	in := v.in
	d.mu.Unlock()
	if in == nil {
		return false
	}
	_, err = in.Write(append(data, '\n'))
	return err == nil
}

// value: alias of hello v1, the line a guest of any version reads: its
// keys keep the words v2 wrote.
func (d *Engine) hello(v *vmState) {
	// invariant: the keys a guest was given are recorded once its hello is
	// written to it, so a hello whose write failed is sent again at the
	// next walk.
	r := d.rightsOf(context.Background(), v.name)
	keys := d.hostKeys()
	var public string
	d.locked(func() { public = ports.ExposureOf(d.self.On, d.self.DNSName).PublicName })
	env := d.record(v).Env
	if env == nil {
		env = map[string]string{}
	}
	if d.write(v, map[string]any{
		"v": 1, "type": "hello", "host": d.m.ThisMacName(), "vm": v.name, "public_host": public,
		"keys": keys, "env": env, "ignored": []int{d.o.GuestPort}, "min_port": r.Floor(),
	}) {
		d.locked(func() { v.keys = strings.Join(keys, "\n") })
	}
}

func (d *Engine) rehello(v *vmState) {
	d.mu.Lock()
	connected, was := v.guest == engine.GuestConnected, v.keys
	d.mu.Unlock()
	if connected && strings.Join(d.hostKeys(), "\n") != was {
		d.hello(v)
	}
}

type guestMessage struct {
	Type    string      `json:"type"`
	ID      string      `json:"id"`
	Op      string      `json:"op"`
	Port    int         `json:"port"`
	IP      string      `json:"ip"`
	Process string      `json:"process"`
	Quiet   bool        `json:"quiet"`
	Ports   []guestPort `json:"ports"`
}

type guestPort struct {
	Port    int    `json:"port"`
	IP      string `json:"ip"`
	Process string `json:"process"`
	Quiet   bool   `json:"quiet"`
}

func (d *Engine) inReservationOrder(vm string, in []guestPort) []guestPort {
	d.mu.Lock()
	defer d.mu.Unlock()
	at := func(p guestPort) int {
		if i := d.reservationIndex(vm, p.Port); i >= 0 {
			return i
		}
		return len(d.reservations)
	}
	return slices.SortedStableFunc(slices.Values(in), func(a, b guestPort) int {
		return cmp.Or(cmp.Compare(at(a), at(b)), cmp.Compare(a.Port, b.Port))
	})
}

func (d *Engine) fromGuest(ctx context.Context, v *vmState, line []byte) {
	var m guestMessage
	if ctx.Err() != nil || json.Unmarshal(line, &m) != nil {
		return
	}
	name := v.name
	switch m.Type {
	case "ready":
		d.retryBeforeReady(ctx, name)
		d.mu.Lock()
		v.guest, v.lastErr = engine.GuestConnected, ""
		d.mu.Unlock()
	case "snapshot":
		seen := map[int]bool{}
		heard := make([]ports.Listener, 0, len(m.Ports))
		quiet := map[int]ports.Listener{}
		// invariant: a snapshot is acted on in the order the reservations are
		// kept in, the ports with none after them by port, so the shares a
		// guest's first scan makes land in the tailnet's list in the order the
		// first tick makes them in, whichever of the two a start's adoption
		// lets come first.
		for _, p := range d.inReservationOrder(name, m.Ports) {
			l := ports.Listener{Port: p.Port, Bind: p.IP, Process: p.Process}
			if p.Quiet && !d.reserved(name, p.Port) {
				quiet[p.Port] = l
				continue
			}
			seen[p.Port] = true
			heard = append(heard, l)
			d.listen(ctx, name, p.Port, p.IP, p.Process)
		}
		d.setQuiet(name, quiet)
		d.hear(name, heard)
		d.unlistenExcept(name, seen)
	case "listen":
		l := ports.Listener{Port: m.Port, Bind: m.IP, Process: m.Process}
		if m.Quiet && !d.reserved(name, m.Port) {
			d.keepQuiet(name, l)
			return
		}
		d.hear(name, append(d.heardOf(name), l))
		d.listen(ctx, name, m.Port, m.IP, m.Process)
	case "unlisten":
		d.dropQuiet(name, m.Port)
		d.hear(name, slices.DeleteFunc(d.heardOf(name), func(l ports.Listener) bool { return l.Port == m.Port }))
		d.unlisten(name, m.Port)
	case "request":
		d.answerGuest(ctx, v, m)
	}
}

func (d *Engine) answerGuest(ctx context.Context, v *vmState, m guestMessage) {
	result, err := d.guestRequest(ctx, v.name, m)
	reply := map[string]any{"v": 1, "type": "reply", "id": m.ID, "ok": err == nil}
	if err != nil {
		var op *enginecalls.OpError
		if !errors.As(err, &op) {
			op = fault(enginecalls.Internal, err.Error(), "station ports")
		}
		reply["error"] = op
	} else {
		reply["result"] = result
	}
	d.write(v, reply)
}

func (d *Engine) guestRequest(ctx context.Context, vm string, m guestMessage) (any, error) {
	switch m.Op {
	case "ports":
		return d.surveyed(ctx, vm), nil
	case "reserve":
		// invariant: a guest's share is checked as the owner's is, on the
		// engine's side: its own binary is not trusted to have done it.
		if err := ports.Shareable(m.Port); err != nil {
			return nil, fault(enginecalls.IgnoredPort, err.Error(), "Machines never shares port 22 nor a port below 1024")
		}
		// invariant: a guest's share is judged by its VM's rights, never
		// made as the owner's: one they do not open is refused, one they
		// open takes their audience and is theirs to judge again.
		if r := d.rightsOf(ctx, vm); !r.Allows(m.Port) {
			return nil, fault(enginecalls.NotAllowed, "port "+strconv.Itoa(m.Port)+" is outside the rights of "+vm+" ("+r.Said()+")", "on its Mac: station ports share "+vm+" "+strconv.Itoa(m.Port))
		}
		return d.shareOf(ctx, vm, m.Port, ports.ByRights, "")
	case "release":
		return d.stopSharing(ctx, vm, m.Port)
	}
	return nil, fault(enginecalls.UnknownOp, "unknown op \""+m.Op+"\"", "station ports")
}

func joinPort(ip string, port int) string {
	if strings.Contains(ip, ":") {
		return "[" + ip + "]:" + strconv.Itoa(port)
	}
	return ip + ":" + strconv.Itoa(port)
}

// invariant: a VM's environment is rendered at each of its runs, from its
// rights, the packages its Machinefile installs and Serve's state read
// then, never at an adoption, so it holds for the whole of a run, and a
// persistent VM picks up the public URLs at its first start after Serve
// turns on. A port a package its Machinefile installs sets an env for,
// inside the rights, is reserved then, before anything listens, so the
// server started on it reads its URL; a VM that installs no such package
// reserves none.
func (d *Engine) renderEnv(ctx context.Context, v *vmState) {
	r := d.loadRights(ctx, v.name)
	installs, read := d.installsOf(ctx, v.name)
	env, rec := d.envLocked(ctx, v, r, installs, read, d.policy())
	if maps.Equal(env, rec.Env) || len(env) == 0 && len(rec.Env) == 0 {
		return
	}
	rec.Env = env
	if d.m.Save(rec) == nil {
		d.editRecord(v, func(rec *model.VMRecord) { rec.Env = env })
	}
}

func (d *Engine) envLocked(ctx context.Context, v *vmState, r ports.Rights, installs []string, read bool, p ports.Policy) (map[string]string, model.VMRecord) {
	d.mu.Lock()
	defer d.mu.Unlock()
	e := d.exposureLocked()
	env := map[string]string{}
	for _, h := range d.o.Ports {
		if len(h.Env) == 0 {
			continue
		}
		if read && !slices.Contains(installs, h.Package) {
			d.dropUnusedEnvPortLocked(ctx, v.name, h.Port)
			continue
		}
		if !slices.Contains(installs, h.Package) || !r.Allows(h.Port) {
			continue
		}
		l, i := ports.Find(d.reservations, v.name, h.Port)
		if i < 0 {
			reserved, err := d.reserveLocked(ctx, p, v.name, h.Port, r, ports.ByRights, "")
			if err != nil {
				continue
			}
			l = reserved
			d.reservations = append(d.reservations, l)
			d.saveReservations()
		}
		view := ports.ViewOf(l, e, p.HTTPS, ports.PhaseWaiting)
		for name, value := range ports.EnvOf(h.PortHint, view.URLs.Public, e.PublicName) {
			env[name] = value
		}
	}
	if len(env) > 0 {
		env[catalog.PublicNameEnv] = e.PublicName
	}
	return env, v.recordLocked()
}

// invariant: a reservation a run made for a package's env, never seen
// listening and not the owner's, goes when its Machinefile no longer installs
// that package; one that ever listened, or that the owner shared or gave an
// audience, stays until its idle days, a delete or a stop of sharing. The
// caller holds d.mu.
func (d *Engine) dropUnusedEnvPortLocked(ctx context.Context, vm string, port int) {
	i := d.reservationIndex(vm, port)
	if i < 0 {
		return
	}
	l := d.reservations[i]
	if l.By != ports.ByRights || l.Chosen != "" || !l.LastSeenAt.IsZero() {
		return
	}
	d.dropLocked(ctx, vm, port)
	delete(d.svcs, key(vm, port))
}

// value: the packages the Machinefile installs, and whether it could be
// read: a Machinefile that cannot be read installs none and drops nothing.
func (d *Engine) installsOf(ctx context.Context, vm string) ([]string, bool) {
	if d.o.Installs == nil {
		return nil, false
	}
	installs, err := d.o.Installs(ctx, vm)
	if err != nil {
		d.logf(vm+" packages", "its Machinefile could not be read ("+err.Error()+"): no package port is reserved")
		return nil, false
	}
	return installs, true
}
