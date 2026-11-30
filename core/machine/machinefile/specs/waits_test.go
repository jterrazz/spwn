package specs_test

import (
	"encoding/json"
	"slices"
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	systemfake "spwn.sh/core/engine/system/specs/fake"
	"spwn.sh/core/extension"
	"spwn.sh/core/machine/machinefile"
	"spwn.sh/core/machine/machinefile/contract"
	"spwn.sh/specs/systems"
)

// value: a key of the proofs whose name comes before the key it waits on.
var alarm = extension.KeyOf("alarm", saying).After("chores")

// invariant: a key is planned after the keys it waits on, whatever its name, and a step that fails stops every key
// that waits on its key, which is said with the key it waited on; a key that waits on nothing still runs, and a key
// that did not run is not recorded as applied.
func TestAStepThatFailsStopsWhatWaitsOnItInAnotherKey(t *testing.T) {
	project := systemfake.NewFiles()
	project.Lay("Machinefile", []byte("alarm: [ring]\nchores: shout\nwords: [hi]\n"), 0o644)
	dev := extensiontest.NewMachine("dev", machinefile.Compose(project, []extension.Key{alarm, chores, words}, nil)).On(systems.Ubuntu().With(say()))

	_, answered, refused := dev.Command("machinefile", "plan", "--on", "dev", "Machinefile")
	var plan contract.Plan
	if err := json.Unmarshal([]byte(answered), &plan); err != nil {
		t.Fatalf("the plan: %s %s", answered, refused)
	}
	var keys []string
	for _, step := range plan.Steps {
		keys = append(keys, step.Key)
	}
	if want := []string{"chores", "chores", "alarm", "words"}; !slices.Equal(keys, want) {
		t.Errorf("the plan's keys in order: %q, want %q", keys, want)
	}

	_, _, refused = dev.Command("machinefile", "apply", "--on", "dev", "--yes", "Machinefile")
	exit, _, refused := dev.Command("machinefile", "apply", "--on", "dev", "--yes", "Machinefile", "--seen", shownDigest(t, refused))
	if want := "machinefile.step-failed: chores: say shout (exit 1); chores: 1 step(s) after it not run; alarm: 1 step(s) not run, waiting on chores; 1 other step(s) ran"; exit != 1 || refused != want {
		t.Errorf("an apply whose key another waits on fails: exit %d, refused %q; want 1 and %q", exit, refused, want)
	}
	if want := []string{"say shout", "say hi"}; !slices.Equal(dev.Ran, want) {
		t.Errorf("ran %q, want %q", dev.Ran, want)
	}
	record, err := extension.HistoryOf[contract.Record](t.Context(), dev, contract.Applies)
	if err != nil || len(record) != 1 || record[0].Keys["alarm"] != nil || string(record[0].Keys["words"]) != `["hi"]` {
		t.Errorf("the record after a waiting key: %+v, %v", record, err)
	}
}

// invariant: a key that carries out its own steps waits as any key does: when a key it waits on fails, its act is
// not carried out, its steps are said waiting on that key, and it is not recorded.
func TestACarriedKeyWaitsOnTheKeyItNames(t *testing.T) {
	project := systemfake.NewFiles()
	project.Lay("Machinefile", []byte("carried: [hello]\nchores: shout\n"), 0o644)
	key := &carrier{}
	dev := extensiontest.NewMachine("dev", machinefile.Compose(project, []extension.Key{key.key().After("chores"), chores}, nil)).On(systems.Ubuntu().With(say()))
	_, _, refused := dev.Command("machinefile", "apply", "--on", "dev", "--yes", "Machinefile")
	exit, _, refused := dev.Command("machinefile", "apply", "--on", "dev", "--yes", "Machinefile", "--seen", shownDigest(t, refused))
	if want := "machinefile.step-failed: chores: say shout (exit 1); chores: 1 step(s) after it not run; carried: 1 step(s) not run, waiting on chores"; exit != 1 || refused != want {
		t.Errorf("a carried key waiting on a key that failed: exit %d, refused %q; want 1 and %q", exit, refused, want)
	}
	if key.carried != 0 {
		t.Errorf("carried %d times", key.carried)
	}
	if record, _ := extension.HistoryOf[contract.Record](t.Context(), dev, contract.Applies); len(record) > 0 && record[0].Keys["carried"] != nil {
		t.Errorf("a waiting key was recorded: %+v", record)
	}
}
