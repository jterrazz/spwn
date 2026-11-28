package remote_test

import (
	"context"
	"encoding/json"
	"errors"
	"slices"
	"testing"
	"time"

	"github.com/jterrazz/studio-station/apps/engine/core/call"
	"github.com/jterrazz/studio-station/apps/engine/core/fail"
	"github.com/jterrazz/studio-station/apps/engine/core/machine"
	"github.com/jterrazz/studio-station/apps/engine/remote"
	"github.com/jterrazz/studio-station/apps/engine/remote/adapter/fake"
	"github.com/jterrazz/studio-station/apps/engine/remote/contract/contracttest"
)

const mini = "mac-mini"

// value: the laptop, whose Router reaches the mini (a fake second Mac) and
// its own VM linux-1 through its engine (another fake, to tell them apart).
func laptopReaching(t *testing.T, miniVersion string) (r *remote.Router, macs, engine *fake.Dialer, ran *int) {
	t.Helper()
	ran = new(int)
	registry, err := call.NewRegistry(installs(ran))
	if err != nil {
		t.Fatal(err)
	}
	macs, engine = fake.New(), fake.New()
	macs.Serve(mini, fake.Mac{Registry: contracttest.Far(), Profile: contracttest.Mini, Version: miniVersion, VMs: []string{infra.Ref.Name}})
	engine.Serve(laptop.Ref.Name, fake.Mac{Registry: contracttest.Far(), Profile: linux1, Version: "v0.21.0"})
	r = remote.NewRouter(registry, laptop, remote.Reach{
		Macs: macs, Engine: engine, Version: "v0.21.0",
		Locate: func(name string) (machine.Ref, bool) {
			switch name {
			case linux1.Ref.Name:
				return linux1.Ref, true
			case mini:
				return machine.Ref{Name: name}, true
			}
			return machine.Ref{Name: name}, false
		},
		Holder: func(_ context.Context, vm string) (string, error) {
			if vm == infra.Ref.Name {
				return mini, nil
			}
			return "", errNoMachine
		},
	})
	t.Cleanup(r.Close)
	return r, macs, engine, ran
}

func TestOnAnotherMacTheCallRunsThereAndItsAnswerIsWholeHere(t *testing.T) {
	r, _, _, ran := laptopReaching(t, "v0.21.0")
	out, err := call.Invoke(t.Context(), r, machine.Ref{Name: mini}, farInstall, contracttest.InstallIn{App: "jq"}, nil)
	if err != nil {
		t.Fatal(err)
	}
	if out.App != "jq" || out.Warning == nil || out.Warning.Error() != contracttest.Late {
		t.Errorf("installing jq on the mini answered %+v, want jq and its warning as an error", out)
	}
	if *ran != 0 {
		t.Errorf("the install ran %d times on the laptop, want only on the mini", *ran)
	}
}

func TestAVMOfThisMacIsReachedThroughThisMacsEngine(t *testing.T) {
	r, macs, _, _ := laptopReaching(t, "v0.21.0")
	macs.Down(mini)
	out, err := call.Invoke(t.Context(), r, machine.Ref{Name: "linux-1"}, farInstall, contracttest.InstallIn{App: "jq"}, nil)
	if err != nil || out.App != "jq" {
		t.Errorf("installing jq on linux-1: %+v, %v; want it run through the laptop's engine", out, err)
	}
}

func TestAFarBinaryWithoutTheCallIsTooOldAndSaysItsVersion(t *testing.T) {
	r, _, _, _ := laptopReaching(t, "v0.21.0-3-gabcdef1")
	_, err := call.Invoke(t.Context(), r, machine.Ref{Name: mini}, call.Call[struct{}, struct{}, struct{}]{Name: "ports.declare"}, struct{}{}, nil)
	var e *fail.Error
	if !errors.As(err, &e) || e.Type != fail.FarTooOld || e.Subject != mini || e.Detail["version"] != "v0.21.0-3-gabcdef1" || e.Detail["call"] != "ports.declare" {
		t.Errorf("ports.declare on a mini that lacks it: %v, want far-too-old naming the mini, v0.21.0-3-gabcdef1 and the call", err)
	}
}

func TestAFarAnswerInAnotherShapeIsAnotherReleasesDocument(t *testing.T) {
	r, _, _, _ := laptopReaching(t, "dev")
	_, err := call.Invoke(t.Context(), r, machine.Ref{Name: mini}, call.Call[struct{}, contracttest.InstallIn, []string]{Name: farInstall.Name}, contracttest.InstallIn{App: "jq"}, nil)
	var e *fail.Error
	if !errors.As(err, &e) || e.Code != call.FarTooOld || e.Subject != mini || e.Detail["document"] != farInstall.Name || e.Detail["version"] != "dev" {
		t.Errorf("an answer this station cannot read from another version: %v, want far-too-old naming the mini, its version and the call's document", err)
	}
}

func TestAnUnreadableAnswerFromTheSameReleaseIsBadOutput(t *testing.T) {
	r, _, _, _ := laptopReaching(t, "v0.21.0")
	_, err := call.Invoke(t.Context(), r, machine.Ref{Name: mini}, call.Call[struct{}, contracttest.InstallIn, []string]{Name: farInstall.Name}, contracttest.InstallIn{App: "jq"}, nil)
	var e *fail.Error
	if !errors.As(err, &e) || e.Code != call.BadOutput || e.Subject != farInstall.Name {
		t.Errorf("an answer the same release cannot read: %v, want bad output naming the call, never a rebuild", err)
	}
}

func TestAFarMacOnAnotherReleaseIsRefusedAndTheSideBehindIsNamed(t *testing.T) {
	for _, c := range []struct {
		version string
		typ     fail.Type
		code    fail.Code
	}{
		{"v0.0.9", fail.FarTooOld, call.FarTooOld},
		{"v0.20.0", fail.FarTooOld, call.FarTooOld},
		{"v0.21.0-alpha.1", fail.FarTooOld, call.FarTooOld},
		{"v3.2.0", fail.FarTooOld, call.FarTooOld},
		{"v0.21.1", fail.Refused, call.CallerTooOld},
		{"v0.22.0-3-gabcdef1", fail.Refused, call.CallerTooOld},
	} {
		r, _, _, ran := laptopReaching(t, c.version)
		_, err := call.Invoke(t.Context(), r, machine.Ref{Name: mini}, farInstall, contracttest.InstallIn{App: "jq"}, nil)
		var e *fail.Error
		if !errors.As(err, &e) || e.Type != c.typ || e.Code != c.code || e.Subject != mini || e.Detail["version"] != c.version || e.Detail["call"] != "" || *ran != 0 {
			t.Errorf("installing jq on a mini at %s: %v, want %s naming the mini and %s, run nowhere", c.version, err, c.code, c.version)
		}
	}
}

func TestAFarMacOnThisStationsReleaseIsServed(t *testing.T) {
	for _, version := range []string{"v0.21.0", "v0.21.0-4-gabcdef1-dirty", "dev", "dry-run-1018bfdf9"} {
		r, _, _, ran := laptopReaching(t, version)
		if out, err := call.Invoke(t.Context(), r, machine.Ref{Name: mini}, farInstall, contracttest.InstallIn{App: "jq"}, nil); err != nil || out.App != "jq" || *ran != 0 {
			t.Errorf("installing jq on a mini at %s: %+v, %v; want jq installed there", version, out, err)
		}
	}
}

func TestAMacThatDoesNotAnswerIsUnreachableNamed(t *testing.T) {
	r, macs, _, _ := laptopReaching(t, "v0.21.0")
	macs.Down(mini)
	_, err := call.Invoke(t.Context(), r, machine.Ref{Name: mini}, farInstall, contracttest.InstallIn{App: "jq"}, nil)
	var e *fail.Error
	if !errors.As(err, &e) || e.Type != fail.Unreachable || e.Subject != mini {
		t.Errorf("a call to the mini offline: %v, want unreachable naming it", err)
	}
}

func TestAServerRunsAFrameForItsOwnMachineHereAndForItsVMOverItsEngine(t *testing.T) {
	r, _, _, ran := laptopReaching(t, "v0.21.0")
	if _, err := r.Serve(t.Context(), machine.Ref{}, "apps.install-at-target", []byte(`{"App":"jq"}`), nil); err != nil || *ran != 1 {
		t.Errorf("a frame for the laptop itself: %v, ran %d; want it run here once", err, *ran)
	}
	v, err := r.Serve(t.Context(), machine.Ref{Name: "linux-1"}, "apps.install", []byte(`{"App":"jq"}`), nil)
	var out contracttest.InstallOut
	if raw, ok := v.(json.RawMessage); err != nil || !ok || call.Decode(raw, &out) != nil || out.App != "jq" {
		t.Errorf("a frame for linux-1: %v, %v; want it answered by linux-1 over the engine", v, err)
	}
}

func TestAVMOfAnotherMacIsReachedThroughThatMacsEngineNeverByItsOwnName(t *testing.T) {
	r, macs, engine, _ := laptopReaching(t, "v0.21.0")
	macs.Serve(infra.Ref.Name, fake.Mac{Registry: contracttest.Far(), Profile: infra, Version: "v0.21.0"})
	engine.Down(laptop.Ref.Name)
	out, err := call.Invoke(t.Context(), r, machine.Ref{Name: infra.Ref.Name}, farInstall, contracttest.InstallIn{App: "jq"}, nil)
	if err != nil || out.App != "jq" {
		t.Fatalf("installing jq on infra, a VM of the mini: %+v, %v; want it run through the mini's engine", out, err)
	}
	if got := macs.Dialed(); !slices.Equal(got, []string{mini}) {
		t.Errorf("reaching infra dialed %q, want the mini alone, never infra by its own name", got)
	}
}

func TestANameNoMacHoldsIsRefusedWithoutDiallingIt(t *testing.T) {
	r, macs, _, _ := laptopReaching(t, "v0.21.0")
	_, err := call.Invoke(t.Context(), r, machine.Ref{Name: "nope"}, farInstall, contracttest.InstallIn{App: "jq"}, nil)
	if !errors.Is(err, errNoMachine) {
		t.Errorf("a call to nope: %v, want the holder's no-machine answer", err)
	}
	if got := macs.Dialed(); len(got) != 0 {
		t.Errorf("a call to nope dialed %q, want nothing dialed", got)
	}
}

func TestAMacUpgradedWhileTheConnectionLivesServesTheCallItLacked(t *testing.T) {
	r, macs, _, _ := laptopReaching(t, "v0.21.0-3-gabcdef1")
	if _, err := call.Invoke(t.Context(), r, machine.Ref{Name: mini}, portsDeclare, struct{}{}, nil); !isType(err, fail.FarTooOld) {
		t.Fatalf("ports.declare on the mini at v0.21.0-3-gabcdef1: %v, want far-too-old", err)
	}
	macs.Serve(mini, fake.Mac{Registry: withPortsDeclare(t), Profile: contracttest.Mini, Version: "v0.21.0"})
	if _, err := call.Invoke(t.Context(), r, machine.Ref{Name: mini}, portsDeclare, struct{}{}, nil); err != nil {
		t.Errorf("the same ports.declare after the mini is upgraded to v0.21.0: %v, want it declared", err)
	}
}

func TestAMacAsleepAtTheFirstCallAnswersOnceItWakes(t *testing.T) {
	r, macs, _, _ := laptopReaching(t, "v0.21.0")
	macs.Down(mini)
	if _, err := call.Invoke(t.Context(), r, machine.Ref{Name: mini}, farInstall, contracttest.InstallIn{App: "jq"}, nil); !isType(err, fail.Unreachable) {
		t.Fatalf("a call to the mini asleep: %v, want unreachable", err)
	}
	macs.Serve(mini, fake.Mac{Registry: contracttest.Far(), Profile: contracttest.Mini, Version: "v0.21.0"})
	if out, err := call.Invoke(t.Context(), r, machine.Ref{Name: mini}, farInstall, contracttest.InstallIn{App: "jq"}, nil); err != nil || out.App != "jq" {
		t.Errorf("the same call once the mini wakes: %+v, %v; want jq installed there", out, err)
	}
}

func TestAMacWhoseLinkDroppedIsDialedAgainAndOneLiveLinkServesEveryCall(t *testing.T) {
	r, macs, _, _ := laptopReaching(t, "v0.21.0")
	install := func() error {
		_, err := call.Invoke(t.Context(), r, machine.Ref{Name: mini}, farInstall, contracttest.InstallIn{App: "jq"}, nil)
		return err
	}
	if err := errors.Join(install(), install()); err != nil {
		t.Fatal(err)
	}
	macs.Down(mini)
	if err := install(); !isType(err, fail.Unreachable) {
		t.Fatalf("a call after the mini's link dropped: %v, want unreachable", err)
	}
	macs.Serve(mini, fake.Mac{Registry: contracttest.Far(), Profile: contracttest.Mini, Version: "v0.21.0"})
	if err := install(); err != nil {
		t.Errorf("a call once the mini answers again: %v, want it run there", err)
	}
	if got := macs.Dialed(); len(got) != 2 {
		t.Errorf("the mini was dialed %d times, want 2: once for the two calls that shared a live link, once after it dropped", len(got))
	}
}

func TestACallTheLinkLacksNeverCutsTheCallsStillRidingIt(t *testing.T) {
	r, _, _, _ := laptopReaching(t, "v0.21.0-3-gabcdef1")
	updates, err := r.Watch(t.Context(), machine.Ref{Name: mini}, "activity.read", struct{}{}, nil)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := call.Invoke(t.Context(), r, machine.Ref{Name: mini}, portsDeclare, struct{}{}, nil); !isType(err, fail.FarTooOld) {
		t.Fatalf("ports.declare on the mini at v0.21.0-3-gabcdef1: %v, want far-too-old", err)
	}
	read := 0
	for u := range updates {
		if u.Err != nil {
			t.Fatalf("the mini's activity, open while ports.declare was refused: %v after %d samples, want both", u.Err, read)
		}
		read++
	}
	if read != 2 {
		t.Errorf("the mini's activity gave %d samples, want 2", read)
	}
}

func isType(err error, want fail.Type) bool {
	var e *fail.Error
	return errors.As(err, &e) && e.Type == want
}

var portsDeclare = call.Call[struct{}, struct{}, struct{}]{Name: "ports.declare"}

// value: the mini's calls once upgraded to v0.21.0, which adds ports.declare.
func withPortsDeclare(t *testing.T) *call.Registry {
	t.Helper()
	handlers := []call.Handler{call.Bind(call.Call[struct{}, struct{}, struct{}]{
		Name: "ports.declare", Where: call.AtTarget, Applies: machine.Anywhere,
		Run: func(context.Context, struct{}, struct{}, call.Progress) (struct{}, error) { return struct{}{}, nil },
	}, struct{}{})}
	registry, err := call.NewRegistry(handlers)
	if err != nil {
		t.Fatal(err)
	}
	return registry
}

var errNoMachine = errors.New(`no machine named "nope"`)

var farInstall = call.Call[struct{}, contracttest.InstallIn, contracttest.InstallOut]{Name: "apps.install"}

func TestAWatchOfAVMBeingCreatedStaysOpenThroughItsCreateThenIsItsGuests(t *testing.T) {
	for _, how := range []string{"served", "routed"} {
		engine := fake.New()
		engine.Serve(laptop.Ref.Name, fake.Mac{Registry: contracttest.Far(), Profile: linux1, Version: "v0.21.0"})
		registry, err := call.NewRegistry(installs(new(int)))
		if err != nil {
			t.Fatal(err)
		}
		births := make(chan any)
		r := remote.NewRouter(registry, laptop, remote.Reach{
			Engine: engine, Version: "v0.21.0",
			Locate: func(name string) (machine.Ref, bool) { return machine.Ref{Name: name, On: laptop.Ref.Name}, true },
			Unborn: func(_ context.Context, vm, name string) (<-chan any, bool) {
				return births, vm == "linux-4" && name == "activity.read"
			},
		})
		bound, stop := context.WithTimeout(t.Context(), 5*time.Second)
		var updates <-chan call.Update[any]
		if how == "served" {
			updates, err = r.ServeWatch(bound, machine.Ref{Name: "linux-4"}, "activity.read", nil, nil)
		} else {
			updates, err = r.Watch(bound, machine.Ref{Name: "linux-4"}, "activity.read", struct{}{}, nil)
		}
		if err != nil {
			t.Fatalf("%s: %v", how, err)
		}
		next := func() string {
			select {
			case u, open := <-updates:
				if !open {
					return "ended"
				}
				if u.Err != nil {
					return "error: " + u.Err.Error()
				}
				raw, _ := json.Marshal(u.Value)
				return string(raw)
			case <-bound.Done():
				return "silent"
			}
		}
		give := func(v string) {
			select {
			case births <- v:
			case <-bound.Done():
				t.Fatalf("%s: the watch stopped reading births before %q", how, v)
			}
		}
		give("booting 2 of 4")
		if got := next(); got != `"booting 2 of 4"` {
			t.Errorf("%s: first update %s; want the first birth", how, got)
		}
		give("address 3 of 4")
		if got := next(); got != `"address 3 of 4"` {
			t.Errorf("%s: second update %s; want the next birth, the watch still open", how, got)
		}
		if dialed := engine.Dialed(); len(dialed) != 0 {
			t.Errorf("%s: dialed %v while its create runs; want its guest never asked", how, dialed)
		}
		close(births)
		for _, want := range []string{`{"CPU":12}`, `{"CPU":40}`, "ended"} {
			if got := next(); got != want {
				t.Errorf("%s: after the create %s; want %s, its guest's answers", how, got, want)
			}
		}
		stop()
		r.Close()
	}
	engine := fake.New()
	registry, err := call.NewRegistry(installs(new(int)))
	if err != nil {
		t.Fatal(err)
	}
	r := remote.NewRouter(registry, laptop, remote.Reach{
		Engine: engine, Version: "v0.21.0",
		Locate: func(name string) (machine.Ref, bool) { return machine.Ref{Name: name, On: laptop.Ref.Name}, true },
		Unborn: func(context.Context, string, string) (<-chan any, bool) { return nil, false },
	})
	t.Cleanup(r.Close)
	if _, err := r.ServeWatch(t.Context(), machine.Ref{Name: "linux-1"}, "activity.read", nil, nil); err == nil || !slices.Equal(engine.Dialed(), []string{laptop.Ref.Name}) {
		t.Errorf("a VM with no create running: %v, dialed %v; want its guest asked over the engine", err, engine.Dialed())
	}
}

func TestAnAddressWhoseVMHalfIsAComputerIsRefusedAndNothingRuns(t *testing.T) {
	r, macs, engine, ran := laptopReaching(t, "v0.21.0")
	for _, target := range []machine.Ref{{Name: laptop.Ref.Name, On: mini}, {Name: mini, On: laptop.Ref.Name}, {Name: mini, On: mini}} {
		_, err := call.Invoke(t.Context(), r, target, farInstall, contracttest.InstallIn{App: "jq"}, nil)
		var e *fail.Error
		if !errors.As(err, &e) || e.Code != call.NotAVM || e.Subject != target.Name || e.Detail["on"] != target.On {
			t.Errorf("a call at %s answered %v, want it refused as %s is a computer", target.Address(), err, target.Name)
		}
		_, err = r.Serve(t.Context(), target, farInstall.Name, json.RawMessage(`{"App":"jq"}`), nil)
		if !errors.As(err, &e) || e.Code != call.NotAVM {
			t.Errorf("a frame for %s answered %v, want it refused as %s is a computer", target.Address(), err, target.Name)
		}
		_, err = r.ServeWatch(t.Context(), target, "activity.read", nil, nil)
		if !errors.As(err, &e) || e.Code != call.NotAVM {
			t.Errorf("a watch for %s answered %v, want it refused as %s is a computer", target.Address(), err, target.Name)
		}
	}
	if *ran != 0 || len(macs.Dialed()) != 0 || len(engine.Dialed()) != 0 {
		t.Errorf("ran %d here, dialed %v and %v; want nothing run nor dialed", *ran, macs.Dialed(), engine.Dialed())
	}
}

func TestAnAddressOfAnotherComputerNeverReachesThisMacsVMOfThatName(t *testing.T) {
	r, macs, engine, _ := laptopReaching(t, "v0.21.0")
	_, _ = r.Serve(t.Context(), machine.Ref{Name: "linux-1", On: mini}, farInstall.Name, json.RawMessage(`{"App":"jq"}`), nil)
	if len(engine.Dialed()) != 0 || len(macs.Dialed()) != 0 {
		t.Errorf("a frame for linux-1.%s dialed %v and %v; want it never handed to this Mac's linux-1", mini, engine.Dialed(), macs.Dialed())
	}
}

func TestAVMItsComputerDoesNotHoldIsRefusedByThatComputerAndRunsNowhere(t *testing.T) {
	r, macs, engine, ran := laptopReaching(t, "v0.21.0")
	refused := func(what string, err error, vm string) {
		t.Helper()
		var e *fail.Error
		if !errors.As(err, &e) || e.Code != call.NoSuchVM || e.Subject != vm {
			t.Errorf("%s answered %v, want it refused as no VM named %s", what, err, vm)
		}
	}
	_, err := call.Invoke(t.Context(), r, machine.Ref{Name: "nope", On: mini}, farInstall, contracttest.InstallIn{App: "jq"}, nil)
	refused("a call at nope."+mini, err, "nope")
	if got := macs.Dialed(); !slices.Equal(got, []string{mini}) {
		t.Errorf("nope.%s dialed %q, want the mini asked, which refuses it", mini, got)
	}
	for _, target := range []machine.Ref{{Name: "nope", On: laptop.Ref.Name}, {Name: infra.Ref.Name, On: laptop.Ref.Name}} {
		_, err = call.Invoke(t.Context(), r, target, farInstall, contracttest.InstallIn{App: "jq"}, nil)
		refused("a call at "+target.Address(), err, target.Name)
	}
	_, err = call.Invoke(t.Context(), r, machine.Ref{Name: "linux-1", On: "nowhere"}, farInstall, contracttest.InstallIn{App: "jq"}, nil)
	refused("a call at linux-1.nowhere", err, "nowhere")
	frames := []machine.Ref{{Name: "nope"}, {Name: mini}, {Name: "laptop-alias"}, {Name: "nope", On: laptop.Ref.Name}, {Name: "nope", On: "laptop-alias"}, {Name: infra.Ref.Name, On: mini}, {Name: "linux-1", On: mini}}
	for _, frame := range frames {
		subject := frame.Name
		if frame.On == mini {
			subject = frame.Address()
		}
		_, err = r.Serve(t.Context(), frame, "apps.install-at-target", json.RawMessage(`{"App":"jq"}`), nil)
		refused("a frame for "+frame.Address(), err, subject)
		_, err = r.ServeWatch(t.Context(), frame, "apps.list", nil, nil)
		refused("a watch for "+frame.Address(), err, subject)
	}
	if *ran != 0 || len(engine.Dialed()) != 0 || len(macs.Dialed()) != 1 {
		t.Errorf("ran %d here, dialed %v and %v; want nothing run here, no VM asked and the mini dialed once", *ran, engine.Dialed(), macs.Dialed())
	}
}

func TestAComputerIsAskedForItselfWithNoAddressAndItsVMWithItsOwn(t *testing.T) {
	r, macs, _, _ := laptopReaching(t, "v0.21.0")
	var frames []machine.Ref
	macs.Serve(mini, fake.Mac{Registry: contracttest.Far(), Profile: machine.Profile{Ref: machine.Ref{Name: "mac-001"}, Kind: machine.Computer}, Version: "v0.21.0", Relay: seen{&frames}})
	for _, target := range []machine.Ref{{Name: mini}, {Name: infra.Ref.Name}, {Name: infra.Ref.Name, On: mini}} {
		if _, err := call.Invoke(t.Context(), r, target, farInstall, contracttest.InstallIn{App: "jq"}, nil); err != nil {
			t.Errorf("a call at %s on a mini that names itself mac-001: %v, want it answered", target.Address(), err)
		}
	}
	if want := []machine.Ref{{Name: infra.Ref.Name, On: mini}, {Name: infra.Ref.Name, On: mini}}; !slices.Equal(frames, want) {
		t.Errorf("the mini's routing was handed %+v, want %+v: its own frame carries no address, its VM's the address typed", frames, want)
	}
}

type seen struct{ frames *[]machine.Ref }

func (s seen) Invoke(_ context.Context, target machine.Ref, _ string, _ json.RawMessage, _ call.Progress) (any, error) {
	*s.frames = append(*s.frames, target)
	return contracttest.InstallOut{App: "jq"}, nil
}

func (s seen) Watch(context.Context, machine.Ref, string, json.RawMessage, call.Progress) (<-chan call.Update[any], error) {
	return nil, errNoMachine
}
