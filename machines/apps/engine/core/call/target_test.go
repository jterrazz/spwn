package call_test

import (
	"context"
	"errors"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/core/call"
	"github.com/jterrazz/studio-station/apps/engine/core/fail"
	"github.com/jterrazz/studio-station/apps/engine/core/machine"
)

// value: macbook, a computer that holds dev and both, and knows three other
// computers: mini (holds there, both and two), air (silent: it held kept and
// two at its last answer) and sam-studio, which answers to studio.
func macbook() call.Resolver {
	computers := map[string]string{"mini": "mini", "air": "air", "sam-studio": "sam-studio", "studio": "sam-studio", "sam-box": "sam-box", "box": "sam-box"}
	own := map[string]bool{"dev": true, "both": true, "box": true}
	silent := fail.New(fail.Unreachable, call.Unreachable, "air", nil)
	return call.Resolver{
		This: machine.Ref{Name: "macbook"},
		Kind: machine.Computer,
		Computer: func(name string) (string, bool) {
			full, known := computers[name]
			return full, known
		},
		VM: func(name string) bool { return own[name] },
		Holder: func(_ context.Context, vm string) (string, error) {
			switch vm {
			case "there":
				return "mini", nil
			case "kept":
				return "air", nil
			case "two":
				return "", call.Ambiguous(vm, []string{"mini", "air"}, []string{"air"})
			case "quiet":
				return "", silent
			}
			return "", errors.New("unknown")
		},
	}
}

func asked(f call.Resolver) call.Resolver {
	silent := fail.New(fail.Unreachable, call.Unreachable, "air", nil)
	f.Holds = func(_ context.Context, computer, vm string) (bool, error) {
		switch computer + "/" + vm {
		case "mini/there", "mini/both", "mini/two", "air/kept":
			return true, nil
		}
		if computer == "air" {
			return false, silent
		}
		return false, nil
	}
	return f
}

func said(t call.Target, err error) string {
	var refused *fail.Error
	switch {
	case errors.As(err, &refused):
		return string(refused.Code)
	case err != nil:
		return err.Error()
	}
	switch t.Row() {
	case call.ThisMachine:
		return "this"
	case call.OwnVM:
		return "own " + t.VM()
	case call.OtherComputer:
		return "computer " + t.Computer()
	case call.FarVM:
		return "far " + t.VM() + "@" + t.Computer()
	}
	return "nothing"
}

const (
	notAVM    = string(call.NotAVM)
	noSuchVM  = string(call.NoSuchVM)
	ambiguous = string(call.AmbiguousName)
	silence   = string(call.Unreachable)
	malformed = "malformed"
)

type address struct{ typed, resolved, checked, served string }

func addresses() []address {
	// value: every shape of address, and where each of the three verbs puts
	// it: typed (`--on`, apply, exec and every call, through the Router),
	// checked (`use`, `machines ssh`, the pipe: taken only once it names a
	// machine) and served (a frame a computer received). Empty means the
	// same as typed.
	return []address{
		{typed: "", resolved: "this"},
		{typed: "macbook", resolved: "this"},
		{typed: "dev", resolved: "own dev"},
		{typed: "both", resolved: "own both"},
		{typed: "box", resolved: "own box"},
		{typed: "box.macbook", resolved: "own box"},
		{typed: "sam-box", resolved: "computer sam-box", served: noSuchVM},
		{typed: "sam-box.macbook", resolved: notAVM},
		{typed: "box.sam-box", resolved: "far box@sam-box", checked: noSuchVM, served: noSuchVM},
		{typed: "dev.box", resolved: "far dev@sam-box", checked: noSuchVM, served: noSuchVM},
		{typed: "box.mini", resolved: "far box@mini", checked: noSuchVM, served: noSuchVM},
		{typed: "mini", resolved: "computer mini", served: noSuchVM},
		{typed: "air", resolved: "computer air", served: noSuchVM},
		{typed: "studio", resolved: "computer sam-studio", served: noSuchVM},
		{typed: "sam-studio", resolved: "computer sam-studio", served: noSuchVM},
		{typed: "there", resolved: "far there@mini", served: noSuchVM},
		{typed: "kept", resolved: "far kept@air", served: noSuchVM},
		{typed: "two", resolved: ambiguous, served: noSuchVM},
		{typed: "quiet", resolved: silence, served: noSuchVM},
		{typed: "none", resolved: "unknown", served: noSuchVM},
		{typed: "Dev", resolved: "unknown", served: noSuchVM},
		{typed: "MACBOOK", resolved: "unknown", served: noSuchVM},
		{typed: "dev.macbook", resolved: "own dev"},
		{typed: "both.macbook", resolved: "own both"},
		{typed: "there.macbook", resolved: noSuchVM},
		{typed: "nope.macbook", resolved: noSuchVM},
		{typed: "DEV.macbook", resolved: noSuchVM},
		{typed: "there.mini", resolved: "far there@mini", served: noSuchVM},
		{typed: "both.mini", resolved: "far both@mini", served: noSuchVM},
		{typed: "two.mini", resolved: "far two@mini", served: noSuchVM},
		{typed: "dev.mini", resolved: "far dev@mini", checked: noSuchVM, served: noSuchVM},
		{typed: "nope.mini", resolved: "far nope@mini", checked: noSuchVM, served: noSuchVM},
		{typed: "dev.studio", resolved: "far dev@sam-studio", checked: noSuchVM, served: noSuchVM},
		{typed: "kept.air", resolved: "far kept@air", served: noSuchVM},
		{typed: "ghost.air", resolved: "far ghost@air", checked: silence, served: noSuchVM},
		{typed: "dev.air", resolved: "far dev@air", checked: silence, served: noSuchVM},
		{typed: "mini.macbook", resolved: notAVM},
		{typed: "macbook.macbook", resolved: notAVM},
		{typed: "macbook.mini", resolved: notAVM},
		{typed: "mini.mini", resolved: notAVM},
		{typed: "mini.air", resolved: notAVM},
		{typed: "studio.mini", resolved: "far studio@mini", checked: noSuchVM, served: noSuchVM},
		{typed: "macbook.nowhere", resolved: notAVM},
		{typed: "dev.nowhere", resolved: noSuchVM, served: "own dev"},
		{typed: "dev.MACBOOK", resolved: noSuchVM, served: "own dev"},
		{typed: "nope.nowhere", resolved: noSuchVM},
		{typed: "there.nowhere", resolved: noSuchVM},
		{typed: ".", resolved: malformed},
		{typed: ".mini", resolved: malformed},
		{typed: "dev.", resolved: malformed},
		{typed: "dev.mini.air", resolved: malformed},
		{typed: "dev..mini", resolved: malformed},
		{typed: "..", resolved: malformed},
	}
}

func TestEveryAddressResolvesToTheMachineItNamesOrIsRefused(t *testing.T) {
	verbs := []struct {
		name string
		run  func(machine.Ref) (call.Target, error)
		want func(resolved, checked, served string) string
	}{
		{"typed", func(r machine.Ref) (call.Target, error) { return macbook().Resolve(t.Context(), r) }, func(resolved, _, _ string) string { return resolved }},
		{"checked", func(r machine.Ref) (call.Target, error) { return asked(macbook()).Resolve(t.Context(), r) }, func(resolved, checked, _ string) string {
			if checked != "" {
				return checked
			}
			return resolved
		}},
		{"served", func(r machine.Ref) (call.Target, error) { return macbook().Serve(r) }, func(resolved, _, served string) string {
			if served != "" {
				return served
			}
			return resolved
		}},
	}
	others := map[string]bool{"mini": true, "air": true, "studio": true, "sam-studio": true, "box": true, "sam-box": true}
	for _, a := range addresses() {
		typed, bad := machine.Ref{}, error(nil)
		if a.typed != "" {
			typed, bad = machine.ParseAddress(a.typed)
		}
		if (bad != nil) != (a.resolved == malformed) {
			t.Errorf("%q parsed as %+v, %v; want %s", a.typed, typed, bad, a.resolved)
		}
		if bad != nil {
			continue
		}
		for _, verb := range verbs {
			target, err := verb.run(typed)
			got, want := said(target, err), verb.want(a.resolved, a.checked, a.served)
			if got != want {
				t.Errorf("%q %s: %s, want %s", a.typed, verb.name, got, want)
			}
			if err != nil && target != (call.Target{}) {
				t.Errorf("%q %s: refused, and still a target %s", a.typed, verb.name, said(target, nil))
			}
			if others[typed.On] && err == nil && target.Row() != call.FarVM {
				t.Errorf("%q %s: %s; an address on another computer never runs on this one nor on its VMs", a.typed, verb.name, got)
			}
			if typed.On != "" && err == nil && (target.Row() == call.ThisMachine || target.Row() == call.OtherComputer) {
				t.Errorf("%q %s: %s; a full address is a VM or is refused, never a computer", a.typed, verb.name, got)
			}
			if verb.name == "served" && err == nil && target.Row() != call.ThisMachine && target.Row() != call.OwnVM {
				t.Errorf("%q served: %s; a computer serves itself and its VMs alone", a.typed, got)
			}
			if err == nil && target.VM() != "" && target.Ref() != (machine.Ref{Name: target.VM(), On: target.Computer()}) {
				t.Errorf("%q %s: a frame for %+v, want the VM with its computer", a.typed, verb.name, target.Ref())
			}
			if err == nil && target.VM() == "" && target.Ref() != (machine.Ref{}) {
				t.Errorf("%q %s: a frame for %+v, want no address for a computer, which its connection names", a.typed, verb.name, target.Ref())
			}
		}
	}
}

func TestAComputerWithNoRecordsKnowsItselfAlone(t *testing.T) {
	bare := call.Resolver{This: machine.Ref{Name: "macbook"}, Kind: machine.Computer}
	for typed, want := range map[string]string{"macbook": "this", "mini": noSuchVM, "dev.macbook": noSuchVM, "dev.mini": noSuchVM, "macbook.mini": notAVM} {
		ref, _ := machine.ParseAddress(typed)
		if got := said(bare.Resolve(t.Context(), ref)); got != want {
			t.Errorf("%q typed on a computer with no records: %s, want %s", typed, got, want)
		}
	}
	if got := said(bare.Serve(machine.Ref{Name: "dev", On: "macbook"})); got != noSuchVM {
		t.Errorf("a frame for dev.macbook on a computer that holds no VM: %s, want it refused", got)
	}
}

func TestAVMResolvesItselfAloneAndServesEveryFrameItsEngineHandsIt(t *testing.T) {
	guest := call.Resolver{This: machine.Ref{Name: "dev"}, Kind: machine.Workspace, VM: func(string) bool { return true }}
	for typed, want := range map[string]string{"dev": "this", "mini": noSuchVM, "dev.macbook": noSuchVM, "other.dev": noSuchVM} {
		ref, _ := machine.ParseAddress(typed)
		if got := said(guest.Resolve(t.Context(), ref)); got != want {
			t.Errorf("%q typed in a VM: %s, want %s", typed, got, want)
		}
	}
	for _, frame := range []machine.Ref{{}, {Name: "dev"}, {Name: "dev", On: "macbook"}, {Name: "dev", On: "mac-001"}} {
		if got := said(guest.Serve(frame)); got != "this" {
			t.Errorf("a frame for %+v in the VM dev: %s, want it run there", frame, got)
		}
	}
}

func TestARefusalNamesWhatWasTyped(t *testing.T) {
	for typed, want := range map[string]string{
		"nope.mini":    "remote.no-such-vm nope on=mini",
		"nope.macbook": "remote.no-such-vm nope on=macbook",
		"dev.nowhere":  "remote.no-such-vm nowhere",
		"mini.macbook": "remote.not-a-vm mini on=macbook",
		"dev.studio":   "remote.no-such-vm dev on=sam-studio",
	} {
		ref, _ := machine.ParseAddress(typed)
		_, err := asked(macbook()).Resolve(t.Context(), ref)
		var e *fail.Error
		if !errors.As(err, &e) {
			t.Errorf("%q: %v, want a refusal", typed, err)
			continue
		}
		got := string(e.Code) + " " + e.Subject
		if on := e.Detail["on"]; on != "" {
			got += " on=" + on
		}
		if got != want {
			t.Errorf("%q refused as %s, want %s", typed, got, want)
		}
	}
}
