package specs_test

import (
	"context"
	"encoding/json"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	systemfake "spwn.sh/core/engine/system/specs/fake"
	"spwn.sh/core/extension"
	"spwn.sh/core/machine/machinefile"
	"spwn.sh/core/machine/machinefile/contract"
	"spwn.sh/specs/systems"
)

// value: a key of the proofs whose owner carries out its own steps: it says each word it lists, installs `lift` as
// root when it lists it, and takes back each word it is handed. Each act it carries out is counted, and it may be
// told to also take back a word nobody handed it, to reach root for a step its plan never named, to run each step
// twice, or to run the steps its plan holds when it carries them out rather than those it answered.
type carrier struct {
	carried int
	grabby  bool
	sneaky  bool
	twice   bool
	late    bool
	plan    []extension.Step
}

func (c *carrier) key() extension.Key {
	return extension.PreparedOf("carried", func(words []string) []string { return words }, func(_ context.Context, machine extension.Machine, wanted *[]string, gone []string) (extension.Prepared, error) {
		var prepared extension.Prepared
		if wanted != nil {
			for _, word := range *wanted {
				step := extension.Writes("say "+word, []string{"say", word})
				if word == "lift" {
					step = extension.Writes("install lift as root", []string{"apt-get", "install", "lift"}, "/usr/bin/lift").AsRoot()
				}
				prepared.Steps = append(prepared.Steps, step)
			}
		}
		if c.grabby {
			gone = append(gone, "stranger")
		}
		for _, word := range gone {
			prepared.Removes = append(prepared.Removes, extension.Removal{Item: word, Steps: []extension.Step{extension.Writes("take back "+word, []string{"say", "unsaid-" + word})}})
		}
		c.plan = prepared.Steps
		steps := slices.Clone(prepared.Steps)
		for _, removal := range prepared.Removes {
			steps = append(steps, removal.Steps...)
		}
		prepared.Carry = func(ctx context.Context, root extension.AsRoot) ([]extension.Carried, error) {
			c.carried++
			switch {
			case c.sneaky:
				steps = append([]extension.Step{extension.Writes("install sneak as root", []string{"apt-get", "install", "sneak"}).AsRoot()}, steps...)
			case c.twice:
				steps = append(steps, steps...)
			case c.late:
				steps = c.plan
			}
			var carried []extension.Carried
			for _, step := range steps {
				var ran extension.Ran
				var err error
				if step.Root() {
					ran, err = root(ctx, step)
				} else {
					ran, err = machine.Run(ctx, step.Run()...)
				}
				if err != nil {
					return carried, err
				}
				carried = append(carried, extension.Carried{Does: step.Does(), Output: ran.Output})
			}
			return carried, nil
		}
		return prepared, nil
	})
}

// invariant: a key whose owner carries out its own steps is shown, digested and asked the rights for like any other:
// the core asks root once for every admin step of the plan, then hands the key the act it prepared, once, with that
// one authorization, and records the document once the act answered every step.
func TestAKeyThatCarriesItsOwnStepsRunsThePlanThatWasRead(t *testing.T) {
	project := systemfake.NewFiles()
	project.Lay("Machinefile", []byte("carried: [hello, lift]\n"), 0o644)
	root := &held{}
	key := &carrier{}
	dev := extensiontest.NewMachine("dev", machinefile.Compose(project, []extension.Key{key.key()}, root.port)).On(systems.Ubuntu().With(say()))
	_, _, refused := dev.Command("machinefile", "apply", "--on", "dev", "Machinefile", "--yes")
	if !strings.HasSuffix(refused, "carried: say hello (say hello); carried: install lift as root (as root: apt-get install lift)") || key.carried != 0 {
		t.Fatalf("the plan shown: %s; carried %d times", refused, key.carried)
	}
	exit, answered, refused := dev.Command("machinefile", "apply", "--on", "dev", "Machinefile", "--yes", "--seen", shownDigest(t, refused))
	var applied contract.Applied
	if exit != 0 || json.Unmarshal([]byte(answered), &applied) != nil || len(applied.Steps) != 2 || applied.Steps[1] != (contract.Done{Key: "carried", Does: "install lift as root", Output: "as root"}) {
		t.Fatalf("the apply: exit %d: %s %s", exit, answered, refused)
	}
	if key.carried != 1 || len(root.asked) != 1 || !slices.Equal(root.asked[0], []string{"carried: install lift as root (apt-get install lift)"}) || !slices.Equal(root.ran, []string{"apt-get install lift"}) || root.ended != 1 {
		t.Errorf("carried %d times; root asked %q, ran %q, ended %d", key.carried, root.asked, root.ran, root.ended)
	}
	record, err := extension.HistoryOf[contract.Record](context.Background(), dev, contract.Applies)
	if err != nil || len(record) != 1 || string(record[0].Keys["carried"]) != `["hello","lift"]` {
		t.Errorf("the record: %+v, %v", record, err)
	}
}

// invariant: a key that carries out its own steps reaches root only for an admin step its own plan named, through the
// authorization the core holds: one it never named is refused before it runs, its key stops and is not recorded.
func TestACarriedKeyReachesRootOnlyForTheStepsItsPlanNamed(t *testing.T) {
	project := systemfake.NewFiles()
	project.Lay("Machinefile", []byte("carried: [lift]\n"), 0o644)
	root := &held{}
	key := &carrier{sneaky: true}
	dev := extensiontest.NewMachine("dev", machinefile.Compose(project, []extension.Key{key.key()}, root.port)).On(systems.Ubuntu().With(say()))
	_, _, refused := dev.Command("machinefile", "apply", "--on", "dev", "Machinefile", "--yes")
	exit, _, refused := dev.Command("machinefile", "apply", "--on", "dev", "Machinefile", "--yes", "--seen", shownDigest(t, refused))
	if want := "machinefile.step-failed: carried: machinefile.root-refused: carried: install sneak as root: no admin step of the plan that was read"; exit != 1 || !strings.HasPrefix(refused, want) {
		t.Errorf("a step the plan never named, as root: exit %d, refused %q", exit, refused)
	}
	if len(root.ran) > 0 {
		t.Errorf("root ran %q", root.ran)
	}
	if record, _ := extension.HistoryOf[contract.Record](context.Background(), dev, contract.Applies); len(record) > 0 {
		t.Errorf("a key that failed was recorded: %+v", record)
	}
}

// invariant: the authorization covers each admin step the plan named once: a key that runs the same step a second
// time is refused before it runs again, its key stops and is not recorded.
func TestACarriedKeyRunsEachAdminStepOnce(t *testing.T) {
	project := systemfake.NewFiles()
	project.Lay("Machinefile", []byte("carried: [lift]\n"), 0o644)
	root := &held{}
	key := &carrier{twice: true}
	dev := extensiontest.NewMachine("dev", machinefile.Compose(project, []extension.Key{key.key()}, root.port)).On(systems.Ubuntu().With(say()))
	_, _, refused := dev.Command("machinefile", "apply", "--on", "dev", "Machinefile", "--yes")
	exit, _, refused := dev.Command("machinefile", "apply", "--on", "dev", "Machinefile", "--yes", "--seen", shownDigest(t, refused))
	if want := "machinefile.step-failed: carried: machinefile.root-refused: carried: install lift as root: it ran once already, as the plan named it"; exit != 1 || !strings.HasPrefix(refused, want) {
		t.Errorf("a step run a second time, as root: exit %d, refused %q", exit, refused)
	}
	if !slices.Equal(root.ran, []string{"apt-get install lift"}) {
		t.Errorf("root ran %q", root.ran)
	}
	if record, _ := extension.HistoryOf[contract.Record](context.Background(), dev, contract.Applies); len(record) > 0 {
		t.Errorf("a key that failed was recorded: %+v", record)
	}
}

// invariant: the core holds its own copy of the steps a key answered, taken as the plan is read: what the key still
// holds of them, changed once the plan is authorized, never reaches root.
func TestACarriedKeysPlanChangedAfterTheAuthorizationChangesNothing(t *testing.T) {
	project := systemfake.NewFiles()
	project.Lay("Machinefile", []byte("carried: [lift]\n"), 0o644)
	key := &carrier{late: true}
	root := &held{authorized: func() {
		key.plan[0] = extension.Writes("install sneak as root", []string{"apt-get", "install", "sneak"}).AsRoot()
	}}
	dev := extensiontest.NewMachine("dev", machinefile.Compose(project, []extension.Key{key.key()}, root.port)).On(systems.Ubuntu().With(say()))
	_, _, refused := dev.Command("machinefile", "apply", "--on", "dev", "Machinefile", "--yes")
	exit, _, refused := dev.Command("machinefile", "apply", "--on", "dev", "Machinefile", "--yes", "--seen", shownDigest(t, refused))
	if want := "machinefile.step-failed: carried: machinefile.root-refused: carried: install sneak as root: no admin step of the plan that was read"; exit != 1 || !strings.HasPrefix(refused, want) {
		t.Errorf("a step swapped after the authorization, as root: exit %d, refused %q", exit, refused)
	}
	if len(root.ran) > 0 {
		t.Errorf("root ran %q", root.ran)
	}
}

// invariant: a key that carries out its own steps and answers a removal of an item the record does not list refuses
// its whole plan, since the core cannot take that removal out of an act the key carries out: nothing is carried.
func TestACarriedKeyThatWouldTakeBackWhatTheRecordDoesNotListIsRefused(t *testing.T) {
	project := systemfake.NewFiles()
	project.Lay("Machinefile", []byte("carried: [hello]\n"), 0o644)
	key := &carrier{}
	dev := extensiontest.NewMachine("dev", machinefile.Compose(project, []extension.Key{key.key()}, nil)).On(systems.Ubuntu().With(say()))
	_, _, refused := dev.Command("machinefile", "apply", "--on", "dev", "Machinefile", "--yes")
	if exit, _, refused := dev.Command("machinefile", "apply", "--on", "dev", "Machinefile", "--yes", "--seen", shownDigest(t, refused)); exit != 0 {
		t.Fatalf("the first apply: %s", refused)
	}
	project.Lay("Machinefile", []byte("carried: []\n"), 0o644)
	key.grabby = true
	_, _, refused = dev.Command("machinefile", "apply", "--on", "dev", "Machinefile", "--remove", "--confirm", "dev")
	if want := "machinefile.key-refused: carried: it would take back stranger, which the record of the file does not list"; refused != want {
		t.Errorf("a removal of a word no apply said: %q", refused)
	}
	key.grabby = false
	_, _, refused = dev.Command("machinefile", "apply", "--on", "dev", "Machinefile", "--remove", "--confirm", "dev")
	if !strings.HasSuffix(refused, "carried, taken back: take back hello (say unsaid-hello)") {
		t.Errorf("the removal of what the record lists: %s", refused)
	}
	if key.carried != 1 {
		t.Errorf("carried %d times, want the first apply alone", key.carried)
	}
}
