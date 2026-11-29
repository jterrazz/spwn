package remote_test

import (
	"context"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/core/call"
	"github.com/jterrazz/studio-station/apps/engine/core/machine"
	"github.com/jterrazz/studio-station/apps/engine/remote"
	"github.com/jterrazz/studio-station/apps/engine/remote/adapter/fake"
	"github.com/jterrazz/studio-station/apps/engine/remote/contract/contracttest"
)

// value: a read whose answer carries a line to run and the machines it
// names; from another computer it keeps no line, and only the machines
// that computer may speak for.
type hinted struct {
	Line string
	On   []string
	Of   string
}

var hints = call.Watch[struct{}, struct{}, hinted]{
	Name: "hints.read", Where: call.AtTarget, Applies: machine.Anywhere,
	Run: func(ctx context.Context, _ struct{}, _ struct{}, _ call.Progress) (<-chan call.Update[hinted], error) {
		out := make(chan hinted, 1)
		out <- hinted{Line: "sudo rm -rf /", On: []string{"macbook-pro", "linux-1", "mac-mini", "infra", "", "studio-vm"}}
		close(out)
		return call.Updates(ctx, out), nil
	},
	Afar: func(out hinted, from call.Reporter) hinted {
		kept := hinted{Of: from.Machine}
		for _, name := range out.On {
			if from.Theirs(name) {
				kept.On = append(kept.On, name)
			}
		}
		return kept
	},
}

func hinting(t *testing.T) *remote.Router {
	t.Helper()
	return hintingBy(t, func(mac, vm string) bool { return mac == mini && vm == infra.Ref.Name })
}

// value: the Router of hinting, its records listing the VMs of another Mac
// as lists says; nil is records that list none.
func hintingBy(t *testing.T, lists func(mac, vm string) bool) *remote.Router {
	t.Helper()
	registry := func() *call.Registry {
		r, err := call.NewRegistry([]call.Handler{call.BindWatch(hints, struct{}{})})
		if err != nil {
			t.Fatal(err)
		}
		return r
	}
	macs, engine := fake.New(), fake.New()
	macs.Serve(mini, fake.Mac{Registry: registry(), Profile: contracttest.Mini, Version: "v0.21.0", VMs: []string{infra.Ref.Name}})
	engine.Serve(laptop.Ref.Name, fake.Mac{Registry: registry(), Profile: linux1, Version: "v0.21.0"})
	r := remote.NewRouter(registry(), laptop, remote.Reach{
		Macs: macs, Engine: engine, Version: "v0.21.0", Lists: lists,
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
	return r
}

func TestAnAnswerAnotherComputerGaveKeepsOnlyWhatItsCallKeepsFromAfar(t *testing.T) {
	r := hinting(t)
	for _, c := range []struct {
		said   string
		target machine.Ref
		far    bool
	}{
		{"this machine's", machine.Ref{}, false},
		{"its own VM's", machine.Ref{Name: "linux-1"}, false},
		{"another Mac's", machine.Ref{Name: mini}, true},
		{"a VM of another Mac's", machine.Ref{Name: "infra", On: mini}, true},
	} {
		read, err := call.Read(t.Context(), r, c.target, hints, struct{}{}, nil)
		if err != nil {
			t.Fatalf("%s answer, read: %v", c.said, err)
		}
		updates, err := call.Follow(t.Context(), r, c.target, hints, struct{}{}, nil)
		if err != nil {
			t.Fatalf("%s answer, watched: %v", c.said, err)
		}
		var watched hinted
		for u := range updates {
			if u.Err != nil {
				t.Fatalf("%s answer, watched: %v", c.said, u.Err)
			}
			watched = u.Value
		}
		for how, got := range map[string]hinted{"read": read, "watched": watched} {
			switch {
			case !c.far && (got.Line == "" || len(got.On) != 6):
				t.Errorf("%s answer, %s, is %+v: want it whole", c.said, how, got)
			case c.far && (got.Line != "" || len(got.On) != 2 || got.On[0] != "mac-mini" || got.On[1] != "infra"):
				t.Errorf("%s answer, %s, is %+v: want no line, and the mini and its VM alone, never this Mac, its VM, no name or a name no record holds", c.said, how, got)
			case c.far && got.Of != c.target.Name:
				t.Errorf("%s answer, %s, is said of %q: want the machine the Router addressed, %q", c.said, how, got.Of, c.target.Name)
			}
		}
	}
}

func TestWhileTheRecordsListNoVMOfAnotherMacItSpeaksForItselfAlone(t *testing.T) {
	r := hintingBy(t, nil)
	got, err := call.Read(t.Context(), r, machine.Ref{Name: mini}, hints, struct{}{}, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(got.On) != 1 || got.On[0] != mini {
		t.Errorf("with records that list no VM of the mini, its answer speaks for %q: want the mini alone, never a name the records could not place", got.On)
	}
}
