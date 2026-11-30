package specs_test

import (
	"context"
	"errors"
	"slices"
	"testing"
	"time"

	systemfake "spwn.sh/core/engine/system/specs/fake"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/record"
	guests "spwn.sh/core/machine/hypervisor/contract"
	hypervisorfake "spwn.sh/core/machine/hypervisor/specs/fake"
	"spwn.sh/core/machine/machine"
	"spwn.sh/core/machine/machine/contract"
)

// value: a released engine of the proofs, which answers at its one place while answering says so.
func releasedAt(place string, answering *bool) machine.Released {
	return func() (string, bool) {
		if *answering {
			return place, true
		}
		return "", false
	}
}

func homeHolding(files *systemfake.Files) func(context.Context) (machine.Home, error) {
	return func(context.Context) (machine.Home, error) {
		return machine.Home{Path: "/Users/owner", Files: files, Account: "/Users/owner"}, nil
	}
}

func codeOf(err error) string {
	var known *failure.Error
	if !errors.As(err, &known) {
		return ""
	}
	return string(known.Mode.Code)
}

// invariant: the engine's own machines compose only in a home that holds the owner's marker, a plain file, and only
// while the released Spwn's engine answers nowhere; each refusal names the marker or the place that answered.
func TestTheEnginesOwnMachinesComposeOnlyBehindTheMarkerAndWhileTheReleasedEngineIsSilent(t *testing.T) {
	ctx := context.Background()
	answering := false
	released := releasedAt("/Users/owner/.local/state/released/engine.sock", &answering)
	files := systemfake.NewFiles()

	err := machine.Allowed(ctx, homeHolding(files), released)
	if codeOf(err) != string(contract.Unmarked.Code) || !failureNames(err, "~/.config/spwn-next/own-machines") {
		t.Errorf("a home with no marker: %v, want %s naming ~/.config/spwn-next/own-machines", err, contract.Unmarked.Code)
	}
	if machine.Marker != ".config/spwn-next/own-machines" {
		t.Errorf("the marker is %q", machine.Marker)
	}
	files.Folder(".config/spwn-next/own-machines")
	if err := machine.Allowed(ctx, homeHolding(files), released); codeOf(err) != string(contract.Unmarked.Code) {
		t.Errorf("a marker that is a folder: %v, want %s", err, contract.Unmarked.Code)
	}

	marked := systemfake.NewFiles()
	marked.Lay(machine.Marker, nil, 0o600)
	if err := machine.Allowed(ctx, homeHolding(marked), released); err != nil {
		t.Errorf("a marked home with the released engine silent: %v, want composed", err)
	}
	answering = true
	err = machine.Allowed(ctx, homeHolding(marked), released)
	if codeOf(err) != string(contract.ReleasedAnswers.Code) || !failureNames(err, "/Users/owner/.local/state/released/engine.sock") {
		t.Errorf("a marked home while the released engine answers: %v, want %s naming its socket", err, contract.ReleasedAnswers.Code)
	}
	failing := func(context.Context) (machine.Home, error) { return machine.Home{}, errors.New("no home") }
	if err := machine.Allowed(ctx, failing, released); codeOf(err) != string(contract.Unmarked.Code) {
		t.Errorf("a home that cannot be opened: %v, want %s", err, contract.Unmarked.Code)
	}
}

func failureNames(err error, subject string) bool {
	var known *failure.Error
	return errors.As(err, &known) && known.Subject == subject
}

// invariant: once the released Spwn's engine answers, nothing of the hypervisor opens: a machine is neither made nor
// started, each refused with `machine.released-answers`, and the hypervisor is asked nothing more.
func TestNothingOfTheHypervisorOpensWhileTheReleasedEngineAnswers(t *testing.T) {
	ctx := context.Background()
	technology := hypervisorfake.New(guests.Guest{Name: "base", Disk: 300})
	opened := 0
	open := func(context.Context) (guests.Hypervisor, error) {
		opened++
		return hypervisorfake.Hypervisor{Technology: technology}, nil
	}
	answering := false
	fleet := machine.Own(machine.Beside(open, releasedAt("/Users/owner/.local/state/released/engine.sock", &answering)), record.InProcess(), func() time.Time { return made }, nil, sudoer, nil, nil, nil, nil, nil, nil)
	router := &call.Router{}
	router.List(fleet.Calls...)
	if _, err := call.Ask(ctx, router, contract.Create, contract.CreateInput{Name: "dev", Image: "base"}); err != nil {
		t.Fatalf("a create while the released engine is silent: %v", err)
	}
	asked, openings := technology.Asked(), opened

	answering = true
	_, created := call.Ask(ctx, router, contract.Create, contract.CreateInput{Name: "two", Image: "base"})
	_, started := call.Ask(ctx, router, contract.Start, contract.NameInput{Name: "dev"})

	for does, err := range map[string]error{"create": created, "start": started} {
		if codeOf(err) != string(contract.ReleasedAnswers.Code) {
			t.Errorf("%s while the released engine answers: %v, want %s", does, err, contract.ReleasedAnswers.Code)
		}
	}
	if opened != openings || !slices.Equal(technology.Asked(), asked) {
		t.Errorf("the hypervisor was opened %d more times and asked %v, want nothing", opened-openings, technology.Asked()[len(asked):])
	}
}
