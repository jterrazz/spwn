package process

import (
	"context"
	"errors"
	"net/netip"
	"strings"
	"sync"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/engine"
	model "github.com/jterrazz/studio-station/apps/engine/machines"
	"github.com/jterrazz/studio-station/apps/engine/machines/contract"
)

func bridged(name string) model.VMRecord {
	return model.VMRecord{Name: name, Lifetime: model.Persistent, Network: model.Bridged}
}

func (f *fakeMachines) owes(owed bool, err error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.owed, f.lockErr = owed, err
}

func (f *fakeMachines) stick(vm string, stuck bool) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.stuck = map[string]bool{vm: stuck}
}

func TestABridgedVMWhoseLockdownCannotBeReadIsNotRun(t *testing.T) {
	h := newHarness(t, bridged("t"))
	h.m.owes(false, errors.New("its image is not read"))
	v, _ := h.d.find("t")
	if err := h.d.start(cancelled(t), v); err == nil {
		t.Error("the start of a bridged VM whose lockdown cannot be read answered no error, want a refusal")
	}
	if h.runs() != 0 {
		t.Errorf("a bridged VM whose lockdown cannot be read was run %d times, want none", h.runs())
	}
}

func TestAVMBehindItsMacWhoseLockdownCannotBeReadIsStillRun(t *testing.T) {
	h := newHarness(t, model.VMRecord{Name: "t", Lifetime: model.Persistent})
	h.m.owes(false, errors.New("its image is not read"))
	v, _ := h.d.find("t")
	if err := h.d.start(cancelled(t), v); err != nil {
		t.Errorf("the start of a VM behind its Mac whose lockdown cannot be read: %v, want a run", err)
	}
	if h.runs() != 1 {
		t.Errorf("a VM behind its Mac whose lockdown cannot be read was run %d times, want 1", h.runs())
	}
}

func TestEveryStartOfABridgedVMThatOwesALockdownIsBehindItsMac(t *testing.T) {
	h := newHarness(t, bridged("t"))
	h.m.owes(true, nil)
	v, _ := h.d.find("t")
	for i := range 3 {
		if err := h.d.start(cancelled(t), v); err != nil {
			t.Fatalf("start %d: %v", i+1, err)
		}
		h.d.disconnect(v)
	}
	for i, on := range h.hv.on {
		if on.Bridged {
			t.Errorf("start %d ran on the Mac's network with no marker read on a run before it", i+1)
		}
	}
}

func TestAPermitLetsOneBootOntoTheNetworkAndNoMore(t *testing.T) {
	h := newHarness(t, bridged("t"))
	h.m.owes(true, nil)
	v, _ := h.d.find("t")
	h.d.locked(func() { v.permit = true })
	for range 2 {
		if err := h.d.start(cancelled(t), v); err != nil {
			t.Fatal(err)
		}
		h.d.disconnect(v)
	}
	if len(h.hv.on) != 2 || !h.hv.on[0].Bridged || h.hv.on[1].Bridged {
		t.Errorf("two starts on one permit ran on %v, want the Mac's network then behind the Mac", h.hv.on)
	}
}

func TestAPermitIsTakenByABootBehindTheMac(t *testing.T) {
	h := newHarness(t, model.VMRecord{Name: "t", Lifetime: model.Persistent})
	h.m.owes(true, nil)
	v, _ := h.d.find("t")
	h.d.locked(func() { v.permit = true })
	_ = h.d.start(cancelled(t), v)
	var kept bool
	h.d.locked(func() { kept = v.permit })
	if kept {
		t.Error("a boot behind the Mac left the permit for a later boot")
	}
}

func TestABridgedVMWhoseImageCarriesNoLockdownRunsOnTheNetworkAtOnce(t *testing.T) {
	h := newHarness(t, bridged("t"))
	v, _ := h.d.find("t")
	if err := h.d.start(cancelled(t), v); err != nil {
		t.Fatal(err)
	}
	var owes bool
	h.d.locked(func() { owes = v.owes })
	if len(h.hv.on) != 1 || !h.hv.on[0].Bridged || owes {
		t.Errorf("it ran on %v, owing %v, want the Mac's network and no marker owed", h.hv.on, owes)
	}
}

func TestNoBootOntoTheNetworkBeginsOnceTheEngineEnds(t *testing.T) {
	h := newHarness(t, bridged("t"))
	h.m.owes(true, nil)
	v, _ := h.d.find("t")
	h.d.stopUnread()
	h.d.locked(func() { v.permit = true })
	if err := h.d.start(cancelled(t), v); err == nil || h.runs() != 0 {
		t.Errorf("a start onto the network after the engine's end: %v with %d runs, want a refusal and none", err, h.runs())
	}
}

func owingRun(t *testing.T, onNetwork bool) (harness, *dialing, *vmState) {
	t.Helper()
	h := newHarness(t, bridged("api"))
	h.m.owes(true, nil)
	g := &dialing{guest: unattached{}}
	h.d.hv, h.d.guests = addressed{h.hv}, g
	h.hv.outlived("api")
	v, _ := h.d.find("api")
	v.run, _ = h.hv.Adopt(t.Context(), "api")
	v.state, v.guest, v.owes, v.bridged = engine.StateRunning, engine.GuestConnecting, true, onNetwork
	return h, g, v
}

func TestARunThatOwesItsMarkerAndWhoseDialReadsNoneIsStopped(t *testing.T) {
	for _, onNetwork := range []bool{false, true} {
		h, _, v := owingRun(t, onNetwork)
		h.d.guestOnce(t.Context(), v, v.gen)
		if got := h.state("api"); got != engine.StateStopped || h.hv.shutdowns() != 1 || h.runs() != 0 {
			t.Errorf("on the network %v: %s after %d shutdowns and %d boots, want stopped by one and no boot", onNetwork, got, h.hv.shutdowns(), h.runs())
		}
	}
}

func TestARunReadLockedDownOnTheNetworkOwesNoMoreAndIsKept(t *testing.T) {
	h, g, v := owingRun(t, true)
	g.locked = true
	h.d.guestOnce(t.Context(), v, v.gen)
	var owes bool
	h.d.locked(func() { owes = v.owes })
	if owes || h.state("api") != engine.StateRunning || h.hv.shutdowns() != 0 {
		t.Errorf("owing %v, %s, %d shutdowns, want no marker owed and the run kept", owes, h.state("api"), h.hv.shutdowns())
	}
}

func (h *fakeHypervisor) onNetwork() int {
	h.mu.Lock()
	defer h.mu.Unlock()
	n := 0
	for _, on := range h.on {
		if on.Bridged {
			n++
		}
	}
	return n
}

func TestARunReadBehindItsMacBootsOnTheNetworkOnlyOnceItsHypervisorSaysItIsOver(t *testing.T) {
	for _, stuck := range []bool{true, false} {
		h, _, v := owingRun(t, false)
		h.m.stick("api", stuck)
		if h.d.keepLock(t.Context(), v, v.gen, nil, true) {
			t.Fatal("the connection of the run behind the Mac was kept, want it given up for the move")
		}
		if got := h.hv.onNetwork(); (got == 0) != stuck || (h.runs() == 0) != stuck {
			t.Errorf("its hypervisor still running it %v: %d boots, %d on the network", stuck, h.runs(), got)
		}
	}
}

func TestAtStartABridgedVMFoundRunningIsReadAtOnce(t *testing.T) {
	for _, locked := range []bool{false, true} {
		h := newHarness(t, bridged("t"))
		h.m.owes(true, nil)
		h.d.hv, h.d.guests = addressed{h.hv}, &dialing{guest: unattached{}, locked: locked}
		h.hv.outlived("t")
		h.d.adopt(cancelled(t))
		v, _ := h.d.find("t")
		var owes bool
		h.d.locked(func() { owes = v.owes })
		if stopped := h.state("t") == engine.StateStopped; stopped == locked || owes == locked {
			t.Errorf("its dial reading its marker %v: stopped %v, owing %v", locked, stopped, owes)
		}
	}
}

func TestAtStartABridgedVMWhoseImageCarriesNoLockdownIsNotReadAndIsLeftRunning(t *testing.T) {
	h := newHarness(t, bridged("t"))
	h.d.hv, h.d.guests = addressed{h.hv}, &dialing{guest: unattached{}}
	h.hv.outlived("t")
	h.d.adopt(cancelled(t))
	if got := h.state("t"); got != engine.StateRunning || h.hv.shutdowns() != 0 {
		t.Errorf("%s after %d shutdowns, want it left running", got, h.hv.shutdowns())
	}
}

// value: a guest met unlocked at its first dial, and that answers no dial
// after it.
type unlockedOnce struct {
	mu    sync.Mutex
	dials int
}

func (g *unlockedOnce) Dial(ctx context.Context, _ string, _ netip.AddrPort, _ model.Network) (Guest, bool, error) {
	g.mu.Lock()
	g.dials++
	first := g.dials == 1
	g.mu.Unlock()
	if first {
		return nil, false, &contract.LockdownError{Cause: "it is on your network and refuses station's key", Unlocked: true}
	}
	<-ctx.Done()
	return nil, false, ctx.Err()
}

func TestAtStartABridgedVMMetUnlockedIsStoppedByTheStartsOwnRead(t *testing.T) {
	h := newHarness(t, bridged("t"))
	h.m.owes(true, nil)
	h.d.hv, h.d.guests = addressed{h.hv}, &unlockedOnce{}
	h.hv.outlived("t")
	h.d.adopt(cancelled(t))
	if got := h.state("t"); got != engine.StateStopped || h.hv.shutdowns() != 1 {
		t.Errorf("%s after %d shutdowns, want stopped by one before the start returns", got, h.hv.shutdowns())
	}
}

func TestARunMetUnlockedOnTheNetworkIsStopped(t *testing.T) {
	h, g, v := owingRun(t, true)
	g.err = &contract.LockdownError{Cause: "it is on your network and refuses station's key", Unlocked: true}
	h.d.guestOnce(t.Context(), v, v.gen)
	if got := h.state("api"); got != engine.StateStopped || h.hv.shutdowns() != 1 {
		t.Errorf("%s after %d shutdowns, want stopped by one", got, h.hv.shutdowns())
	}
}

func TestAtItsEndTheEngineStopsEachRunUnreadOnTheNetworkAndNoOther(t *testing.T) {
	for _, c := range []struct {
		about         string
		onNetwork     bool
		owes, stopped bool
	}{
		{"unread on the network", true, true, true},
		{"read on the network", true, false, false},
		{"unread behind the Mac", false, true, false},
	} {
		h, _, v := owingRun(t, c.onNetwork)
		v.owes = c.owes
		h.d.Stop()
		if got := h.state("api") == engine.StateStopped; got != c.stopped {
			t.Errorf("%s: stopped %v at the engine's end, want %v", c.about, got, c.stopped)
		}
	}
}

func TestAStopTheHypervisorDoesNotMakeIsNeverSaidStopped(t *testing.T) {
	h, _, v := owingRun(t, true)
	h.m.stick("api", true)
	if h.d.cut(t.Context(), v, "why", false) {
		t.Fatal("a cut whose VM still runs answered that it stopped it")
	}
	var detail string
	h.d.locked(func() { detail = v.detail })
	if got := h.state("api"); got != engine.StateRunning || h.hv.shutdowns() != cutTries || !strings.Contains(detail, "could not be stopped") {
		t.Fatalf("%s, %q after %d shutdowns, want running, said not stopped, after %d", got, detail, h.hv.shutdowns(), cutTries)
	}
	h.d.tick(t.Context())
	if got := h.state("api"); got != engine.StateRunning || h.hv.shutdowns() != 2*cutTries {
		t.Fatalf("at the next tick, still running: %s after %d shutdowns, want running and stopped again, %d", got, h.hv.shutdowns(), 2*cutTries)
	}
	h.m.stick("api", false)
	for range 2 {
		h.d.tick(t.Context())
	}
	if got := h.state("api"); got != engine.StateStopped || h.hv.shutdowns() != 2*cutTries {
		t.Errorf("found stopped since: %s after %d shutdowns, want stopped and asked no more than the %d before", got, h.hv.shutdowns(), 2*cutTries)
	}
}

func TestAPermitNeverOutlivesTheMoveThatGaveIt(t *testing.T) {
	h, _, v := owingRun(t, false)
	var mu sync.Mutex
	gone := true
	h.d.o.Mounts = func(context.Context, string) (model.MountsRead, error) {
		mu.Lock()
		defer mu.Unlock()
		if gone {
			return model.MountsRead{}, errors.New("a folder it shares is no folder of this Mac now")
		}
		return model.MountsRead{}, nil
	}
	h.d.keepLock(t.Context(), v, v.gen, nil, true)
	if h.runs() != 0 {
		t.Fatalf("the boot after the read, its folders not read: %d boots, want none", h.runs())
	}
	mu.Lock()
	gone = false
	mu.Unlock()
	if err := h.d.start(cancelled(t), v); err != nil {
		t.Fatal(err)
	}
	if h.runs() != 1 || h.hv.onNetwork() != 0 {
		t.Errorf("the next start: %d boots, %d on the network, want one, behind its Mac", h.runs(), h.hv.onNetwork())
	}
}

func TestAtStartABridgedVMRunningWithNoRunHeldIsStoppedWhenItOwesALockdown(t *testing.T) {
	for _, owed := range []bool{true, false} {
		h := newHarness(t, bridged("t"))
		h.m.owes(owed, nil)
		h.m.stick("t", true)
		h.hv.mu.Lock()
		h.hv.down = func(vm string) { h.m.stick(vm, false) }
		h.hv.mu.Unlock()
		h.d.adopt(cancelled(t))
		if stopped := h.state("t") == engine.StateStopped; stopped != owed || (h.hv.shutdowns() == 1) != owed {
			t.Errorf("owing a lockdown %v: stopped %v by %d shutdowns, want %v", owed, stopped, h.hv.shutdowns(), owed)
		}
	}
}

func TestAtStartABridgedVMWhoseImageCannotBeReadIsLeftAsFound(t *testing.T) {
	h := newHarness(t, bridged("t"))
	h.m.owes(false, errors.New("its image is not read"))
	h.hv.outlived("t")
	h.d.adopt(cancelled(t))
	if got := h.state("t"); got != engine.StateRunning || h.hv.shutdowns() != 0 {
		t.Errorf("%s after %d shutdowns, want it left running", got, h.hv.shutdowns())
	}
}

func TestAtStartABridgedVMThatOwesALockdownAndIsNotReachedOwesItsMarker(t *testing.T) {
	h := newHarness(t, bridged("t"))
	h.m.owes(true, nil)
	h.hv.outlived("t")
	h.d.adopt(cancelled(t))
	v, _ := h.d.find("t")
	var owes, onNetwork, adopted bool
	h.d.locked(func() { owes, onNetwork, adopted = v.owes, v.bridged, v.adopted })
	if !owes || !onNetwork || !adopted {
		t.Errorf("owing %v, on the network %v, adopted %v, want all three", owes, onNetwork, adopted)
	}
}
