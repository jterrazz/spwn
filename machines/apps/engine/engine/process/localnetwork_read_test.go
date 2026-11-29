package process

import (
	"context"
	"encoding/json"
	"errors"
	"testing"
	"time"

	"github.com/jterrazz/studio-station/apps/engine/core/call"
	"github.com/jterrazz/studio-station/apps/engine/core/fail"
	"github.com/jterrazz/studio-station/apps/engine/core/machine"
	"github.com/jterrazz/studio-station/apps/engine/engine"
	"github.com/jterrazz/studio-station/apps/engine/permissions"
)

type permission struct {
	answer permissions.State
	reads  int
}

func (a *permission) read(context.Context) permissions.State {
	a.reads++
	return a.answer
}

func (h harness) after(t *testing.T, d time.Duration, tick int) {
	t.Helper()
	h.clock.At = h.clock.At.Add(d)
	h.d.step(t.Context(), tick)
}

func TestARefusalInTheEnginesFirst90sReadsCheckingAndIsReadAgainEvery2s(t *testing.T) {
	h := newHarness(t)
	a := &permission{answer: permissions.Refused}
	h.d.o.LocalNetwork = a.read
	if err := h.d.Begin(t.Context(), nil); err != nil {
		t.Fatal(err)
	}
	h.d.AskPermission(t.Context(), permissions.LocalNetwork)
	if got := h.d.Hello().Permissions.Of(permissions.LocalNetwork); a.reads != 1 || got != permissions.Checking {
		t.Fatalf("at the owner's ask: %d reads, hello %q, want 1 read and %q", a.reads, got, permissions.Checking)
	}
	h.after(t, time.Second, 1)
	if a.reads != 1 {
		t.Errorf("1 s after its start: %d reads, want none again", a.reads)
	}
	a.answer = permissions.Approved
	h.after(t, time.Second, 2)
	if got := h.d.Hello().Permissions.Of(permissions.LocalNetwork); a.reads != 2 || got != permissions.Approved {
		t.Fatalf("2 s after its start: %d reads, hello %q, want 2 reads and approved", a.reads, got)
	}
	h.after(t, time.Minute, 3)
	if a.reads != 2 {
		t.Errorf("once approved: %d reads, want no more", a.reads)
	}
}

func TestARefusalPast90sReadsNotApprovedThenEvery30s(t *testing.T) {
	h := newHarness(t)
	a := &permission{answer: permissions.Refused}
	h.d.o.LocalNetwork = a.read
	if err := h.d.Begin(t.Context(), nil); err != nil {
		t.Fatal(err)
	}
	h.d.AskPermission(t.Context(), permissions.LocalNetwork)
	for tick := 1; tick <= 44; tick++ {
		h.after(t, 2*time.Second, tick)
		if got := h.d.Hello().Permissions.Of(permissions.LocalNetwork); got != permissions.Checking {
			t.Fatalf("%d s after its start: hello %q, want %q", 2*tick, got, permissions.Checking)
		}
	}
	if a.reads != 45 {
		t.Errorf("over its first 88 s: %d reads, want 45, one every 2 s", a.reads)
	}
	h.after(t, 2*time.Second, 45)
	if got := h.d.Hello().Permissions.Of(permissions.LocalNetwork); got != permissions.Refused {
		t.Fatalf("90 s after its start: hello %q, want %q", got, permissions.Refused)
	}
	h.after(t, 29*time.Second, 46)
	if a.reads != 46 {
		t.Errorf("29 s after its verdict: %d reads, want none again", a.reads)
	}
	a.answer = permissions.Approved
	h.after(t, time.Second, 47)
	if got := h.d.Hello().Permissions.Of(permissions.LocalNetwork); a.reads != 47 || got != permissions.Approved {
		t.Fatalf("30 s after its verdict: %d reads, hello %q", a.reads, got)
	}
}

func TestAnEngineBegunPast90sAfterItsStartReadsARefusalAsNotApproved(t *testing.T) {
	h := newHarness(t)
	h.d.o.LocalNetwork = (&permission{answer: permissions.Refused}).read
	h.d.o.StartedAt = h.clock.At.Add(-2 * time.Minute)
	if err := h.d.Begin(t.Context(), nil); err != nil {
		t.Fatal(err)
	}
	h.d.AskPermission(t.Context(), permissions.LocalNetwork)
	if got := h.d.Hello().Permissions.Of(permissions.LocalNetwork); got != permissions.Refused {
		t.Errorf("begun 2 min after its start: hello %q, want %q", got, permissions.Refused)
	}
}

func TestAnEngineSendsNoDatagramAtItsStartNorAtAnyTickBeforeItIsAsked(t *testing.T) {
	h := newHarness(t)
	a := &permission{answer: permissions.Approved}
	h.d.o.LocalNetwork = a.read
	if err := h.d.Begin(t.Context(), nil); err != nil {
		t.Fatal(err)
	}
	for tick := 1; tick <= 5; tick++ {
		h.after(t, time.Minute, tick)
	}
	if got := h.d.Hello().Permissions.Of(permissions.LocalNetwork); a.reads != 0 || got != permissions.Unknown {
		t.Fatalf("never asked: %d reads, hello %q, want no read and %q", a.reads, got, permissions.Unknown)
	}
	h.d.AskPermission(t.Context(), permissions.LocalNetwork)
	if got := h.d.Hello().Permissions.Of(permissions.LocalNetwork); a.reads != 1 || got != permissions.Approved {
		t.Errorf("once asked: %d reads, hello %q, want 1 read and approved", a.reads, got)
	}
}

func told(ctx context.Context, t *testing.T, h harness, in engine.PermissionIn) error {
	t.Helper()
	raw, err := json.Marshal(in)
	if err != nil {
		t.Fatal(err)
	}
	for _, c := range calls(h.d, nil) {
		if c.Meta().Name == engine.CallTellPermission {
			_, err := c.Invoke(ctx, machine.Profile{}, raw, nil)
			return err
		}
	}
	t.Fatalf("the engine serves no %s", engine.CallTellPermission)
	return nil
}

func TestThePermissionTellCallWritesOnlyWhatAnAppMayReportAndOnlyFromThisMac(t *testing.T) {
	h := newHarness(t)
	if err := h.d.Begin(t.Context(), nil); err != nil {
		t.Fatal(err)
	}
	forged := []engine.PermissionIn{
		{ID: permissions.LocalNetwork, State: permissions.Approved},
		{ID: permissions.TouchID, State: permissions.Approved},
		{ID: permissions.Automation, State: permissions.Approved},
		{ID: permissions.Notifications, State: permissions.Checking},
		{ID: permissions.OpenAtLogin, State: permissions.CannotAskHere},
	}
	for _, in := range forged {
		var e *fail.Error
		if err := told(t.Context(), t, h, in); !errors.As(err, &e) || e.Code != permissions.NotReported {
			t.Errorf("%s told %s %s: %v, want %s", engine.CallTellPermission, in.ID, in.State, err, permissions.NotReported)
		}
		if got := h.d.Hello().Permissions.Of(in.ID); got != permissions.Unknown {
			t.Errorf("after a refused tell of %s %s: hello %q, want it unchanged", in.ID, in.State, got)
		}
	}
	var e *fail.Error
	far := call.WithFar(t.Context())
	if err := told(far, t, h, engine.PermissionIn{ID: permissions.Notifications, State: permissions.Refused}); !errors.As(err, &e) || e.Code != call.HereOnly {
		t.Errorf("%s from another machine: %v, want %s", engine.CallTellPermission, err, call.HereOnly)
	}
	if got := h.d.Hello().Permissions.Of(permissions.Notifications); got != permissions.Unknown {
		t.Errorf("after a tell from another machine: hello %q, want it unchanged", got)
	}
	if err := told(t.Context(), t, h, engine.PermissionIn{ID: permissions.Notifications, State: permissions.Refused}); err != nil {
		t.Fatal(err)
	}
	if got := h.d.Hello().Permissions.Of(permissions.Notifications); got != permissions.Refused {
		t.Errorf("after the menu bar's own tell: hello %q, want refused", got)
	}
}

func TestThePermissionAskCallIsRefusedToAnotherMachineBeforeAnyDatagram(t *testing.T) {
	h := newHarness(t)
	a := &permission{answer: permissions.Refused}
	h.d.o.LocalNetwork = a.read
	if err := h.d.Begin(t.Context(), nil); err != nil {
		t.Fatal(err)
	}
	raw, _ := json.Marshal(engine.PermissionIn{ID: permissions.LocalNetwork})
	for _, c := range calls(h.d, nil) {
		if c.Meta().Name != engine.CallAskPermission {
			continue
		}
		var e *fail.Error
		if _, err := c.Invoke(call.WithFar(t.Context()), machine.Profile{}, raw, nil); !errors.As(err, &e) || e.Code != call.HereOnly {
			t.Errorf("%s from another machine: %v, want %s", engine.CallAskPermission, err, call.HereOnly)
		}
	}
	if a.reads != 0 {
		t.Errorf("an ask from another machine sent %d datagrams, want none", a.reads)
	}
}

func TestALocalNetworkReadPastItsSecondCannotTell(t *testing.T) {
	h := newHarness(t)
	h.d.o.LocalNetwork = func(ctx context.Context) permissions.State {
		<-ctx.Done()
		return permissions.Refused
	}
	h.d.readLocalNetwork(t.Context())
	if got := h.d.Hello().Permissions.Of(permissions.LocalNetwork); got != permissions.Unknown {
		t.Errorf("a read that did not end: hello %q, want none", got)
	}
	listed := permissions.ListingOf("mac", h.d.Hello().Permissions, false)
	if listed.Rows[0].ID != permissions.LocalNetwork || listed.Rows[0].State != permissions.Unknown || listed.Rows[0].Fix.Path != nil {
		t.Errorf("permissions.list after a read that did not end: %+v, want Local Network unknown and owing no fix", listed.Rows[0])
	}
}

func TestPermissionsListFollowsTheRefusalToTheOwnersPermission(t *testing.T) {
	h := newHarness(t)
	a := &permission{answer: permissions.Refused}
	h.d.o.LocalNetwork = a.read
	h.d.o.StartedAt = h.clock.At.Add(-2 * time.Minute)
	if err := h.d.Begin(t.Context(), nil); err != nil {
		t.Fatal(err)
	}
	h.d.AskPermission(t.Context(), permissions.LocalNetwork)
	listed := func() permissions.Row { return permissions.ListingOf("mac", h.d.Hello().Permissions, false).Rows[0] }
	if got := listed(); got.State != permissions.Refused || got.Fix.Path == nil || got.Fix.Pane == nil {
		t.Fatalf("refused past 90 s: %+v, want a refused row owing its fix", got)
	}
	a.answer = permissions.Approved
	h.after(t, 30*time.Second, 1)
	if got := listed(); got.State != permissions.Approved || got.Fix.Path != nil {
		t.Errorf("30 s after the owner approved: %+v, want an approved row owing no fix", got)
	}
}

func TestPermissionsListReadsCheckingThenApprovedInsideTheSettling(t *testing.T) {
	h := newHarness(t)
	a := &permission{answer: permissions.Refused}
	h.d.o.LocalNetwork = a.read
	if err := h.d.Begin(t.Context(), nil); err != nil {
		t.Fatal(err)
	}
	h.d.AskPermission(t.Context(), permissions.LocalNetwork)
	listed := func() permissions.State {
		return permissions.ListingOf("mac", h.d.Hello().Permissions, false).Rows[0].State
	}
	if got := listed(); got != permissions.Checking {
		t.Fatalf("a refusal at the start: %s, want checking", got)
	}
	a.answer = permissions.Approved
	h.after(t, 2*time.Second, 1)
	if got := listed(); got != permissions.Approved {
		t.Errorf("2 s later, approved: %s, want approved", got)
	}
}
