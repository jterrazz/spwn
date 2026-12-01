package specs_test

import (
	"context"
	"errors"
	"testing"

	systemfake "spwn.sh/core/engine/system/specs/fake"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/machine/machine"
	"spwn.sh/core/machine/machine/contract"
)

func homeHolding(files *systemfake.Files) func(context.Context) (machine.Home, error) {
	return func(context.Context) (machine.Home, error) {
		return machine.Home{Path: "/proof/owner", Files: files, Account: "/proof/owner"}, nil
	}
}

func codeOf(err error) string {
	var known *failure.Error
	if !errors.As(err, &known) {
		return ""
	}
	return string(known.Mode.Code)
}

// invariant: the engine's own machines compose only in a home that holds the owner's marker, a plain file, whatever
// else runs on the Mac, the released Spwn's engine among it; each refusal names the marker.
func TestTheEnginesOwnMachinesComposeOnlyBehindTheMarker(t *testing.T) {
	ctx := context.Background()
	files := systemfake.NewFiles()

	err := machine.Allowed(ctx, homeHolding(files))
	if codeOf(err) != string(contract.Unmarked.Code) || !failureNames(err, machine.MarkerSaid) {
		t.Errorf("a home with no marker: %v, want %s naming %s", err, contract.Unmarked.Code, machine.MarkerSaid)
	}
	if machine.Marker != ".config/spwn-next/own-machines" {
		t.Errorf("the marker is %q", machine.Marker)
	}
	files.Folder(".config/spwn-next/own-machines")
	if err := machine.Allowed(ctx, homeHolding(files)); codeOf(err) != string(contract.Unmarked.Code) {
		t.Errorf("a marker that is a folder: %v, want %s", err, contract.Unmarked.Code)
	}

	marked := systemfake.NewFiles()
	marked.Lay(machine.Marker, nil, 0o600)
	if err := machine.Allowed(ctx, homeHolding(marked)); err != nil {
		t.Errorf("a marked home: %v, want composed: the marker alone decides", err)
	}
	failing := func(context.Context) (machine.Home, error) { return machine.Home{}, errors.New("no home") }
	if err := machine.Allowed(ctx, failing); codeOf(err) != string(contract.Unmarked.Code) {
		t.Errorf("a home that cannot be opened: %v, want %s", err, contract.Unmarked.Code)
	}
}

func failureNames(err error, subject string) bool {
	var known *failure.Error
	return errors.As(err, &known) && known.Subject == subject
}
