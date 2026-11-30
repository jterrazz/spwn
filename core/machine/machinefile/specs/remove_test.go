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
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/machine/machinefile"
	"spwn.sh/core/machine/machinefile/contract"
	"spwn.sh/specs/systems"
)

// value: a plan of the proofs that says each word it lists.
func saying(_ context.Context, _ extension.Machine, wanted []string) ([]extension.Step, error) {
	steps := make([]extension.Step, len(wanted))
	for i, word := range wanted {
		steps[i] = extension.Writes("say "+word, []string{"say", word})
	}
	return steps, nil
}

func eachWord(words []string) []string { return words }

// value: a removal of the proofs that takes back each word it is handed.
func unsaying(_ context.Context, _ extension.Machine, items []string) ([]extension.Removal, error) {
	removals := make([]extension.Removal, len(items))
	for i, word := range items {
		removals[i] = extension.Removal{Item: word, Steps: []extension.Step{extension.Writes("take back "+word, []string{"say", "unsaid-" + word})}}
	}
	return removals, nil
}

// value: a key of the proofs that says each word it lists, and, asked to remove, takes back each word it is handed.
var words = extension.RemovingOf(extension.KeyOf("words", saying), eachWord, unsaying)

// value: a key of the proofs that, asked to remove, also answers the removal of a word no apply of it ever said.
var grabby = extension.RemovingOf(extension.KeyOf("grabby", saying), eachWord, func(ctx context.Context, machine extension.Machine, items []string) ([]extension.Removal, error) {
	return unsaying(ctx, machine, append(items, "stranger"))
})

// invariant: the core hands a key's removal only what its record lists and the file no longer does, and runs no step
// for anything else: a key that answers a removal of a word no apply said has nothing taken back.
func TestAKeyRemovesOnlyWhatTheRecordLists(t *testing.T) {
	project := systemfake.NewFiles()
	project.Lay("Machinefile", []byte("grabby: [hello]\n"), 0o644)
	part := machinefile.Compose(project, []extension.Key{grabby}, nil)
	dev := extensiontest.NewMachine("dev", part).On(systems.Ubuntu().With(say()))
	apply := func(args ...string) (int, string) {
		exit, _, refused := dev.Command(append([]string{"machinefile", "apply", "--on", "dev", "Machinefile"}, args...)...)
		return int(exit), refused
	}
	_, refused := apply("--yes")
	if exit, refused := apply("--yes", "--seen", shownDigest(t, refused)); exit != 0 {
		t.Fatalf("the first apply: exit %d: %s", exit, refused)
	}
	project.Lay("Machinefile", []byte("grabby: []\n"), 0o644)
	before := slices.Clone(dev.Ran)
	_, refused = apply("--remove", "--confirm", "dev")
	if strings.Contains(refused, "stranger") {
		t.Errorf("the plan takes back a word no apply said: %s", refused)
	}
	if exit, refused := apply("--remove", "--confirm", "dev", "--seen", shownDigest(t, refused)); exit != 0 {
		t.Fatalf("the removal: exit %d: %s", exit, refused)
	}
	if ran := dev.Ran[len(before):]; !slices.Equal(ran, []string{"say unsaid-hello"}) {
		t.Errorf("the removal ran %q, want the recorded word alone taken back", ran)
	}
}

// value: a key of the proofs whose two steps wait on each other: the second runs only once the first did.
var chores = extension.KeyOf("chores", func(_ context.Context, _ extension.Machine, wanted string) ([]extension.Step, error) {
	return []extension.Step{extension.Writes("say "+wanted, []string{"say", wanted}), extension.Writes("say done", []string{"say", "done"})}, nil
})

// value: a key of the proofs planned in what an image bakes.
var baked = extension.KeyOf("baked", func(_ context.Context, _ extension.Machine, wanted string) ([]extension.Step, error) {
	return []extension.Step{extension.Writes("bake "+wanted, []string{"say", wanted})}, nil
}).In(extension.PhaseImage)

// value: the digest an apply refused for want of one shows, read from its refusal.
func shownDigest(t *testing.T, refused string) string {
	t.Helper()
	digest, _, found := strings.Cut(strings.TrimPrefix(refused, "machinefile.unseen: "), ",")
	if !found || !strings.HasPrefix(refused, "machinefile.unseen: ") {
		t.Fatalf("no plan was shown: %s", refused)
	}
	return digest
}

// invariant: an apply asked to remove takes back what an earlier apply of the same file brought and the file no
// longer lists, and only once the machine's name is typed again: a yes alone, from the command or from any surface,
// removes nothing and runs nothing. A machine whose record is empty has nothing taken back, whatever it holds.
func TestARemovalIsBoundedByTheRecordAndAsksTheMachinesName(t *testing.T) {
	project := systemfake.NewFiles()
	project.Lay("Machinefile", []byte("words: [hello, there]\n"), 0o644)
	part := machinefile.Compose(project, []extension.Key{words}, nil)
	dev := extensiontest.NewMachine("dev", part).On(systems.Ubuntu().With(say()))
	apply := func(machine *extensiontest.Machine, args ...string) (int, string, string) {
		exit, answered, refused := machine.Command(append([]string{"machinefile", "apply", "--on", machine.Name(), "Machinefile"}, args...)...)
		return int(exit), answered, refused
	}
	_, _, refused := apply(dev, "--yes")
	if exit, _, refused := apply(dev, "--seen", shownDigest(t, refused), "--yes"); exit != 0 {
		t.Fatalf("the first apply: exit %d: %s", exit, refused)
	}
	project.Lay("Machinefile", []byte("words: [hello]\n"), 0o644)
	before := slices.Clone(dev.Ran)

	if exit, _, refused := apply(dev, "--remove", "--yes"); exit != 2 || !strings.HasPrefix(refused, "command.bad-usage") {
		t.Errorf("--remove with --yes alone: exit %d, refused %q; want the usage refused", exit, refused)
	}
	if exit, _, refused := apply(dev, "--remove"); exit != 2 || !strings.HasPrefix(refused, "confirmation.name-needed: nothing yet") {
		t.Errorf("--remove with no word: exit %d, refused %q; want the name asked", exit, refused)
	}
	if exit, _, refused := apply(dev, "--remove", "--confirm", "lab"); exit != 2 || refused != "confirmation.mismatch: lab" {
		t.Errorf("--remove with another machine's name: exit %d, refused %q", exit, refused)
	}
	yes := confirmedYes(part, dev)
	if _, err := yes(`{"machinefile":"Machinefile","remove":"true","seen":"0000000000000000"}`); err == nil || !strings.HasPrefix(err.Error(), "confirmation.name-needed") {
		t.Errorf("a yes from another surface was taken for the name: %v", err)
	}
	if !slices.Equal(dev.Ran, before) {
		t.Fatalf("a removal not confirmed by the name ran %q", dev.Ran[len(before):])
	}

	_, _, refused = apply(dev, "--remove", "--confirm", "dev")
	if want := "machinefile.unseen: "; !strings.HasPrefix(refused, want) || !strings.HasSuffix(refused, "words: say hello (say hello); words, taken back: take back there (say unsaid-there)") {
		t.Fatalf("the plan of a removal: %s", refused)
	}
	exit, answered, refused := apply(dev, "--remove", "--confirm", "dev", "--seen", shownDigest(t, refused))
	if exit != 0 || !slices.Equal(dev.Ran[len(before):], []string{"say hello", "say unsaid-there"}) {
		t.Fatalf("the removal: exit %d: %s %s; ran %q", exit, answered, refused, dev.Ran[len(before):])
	}
	_, _, refused = apply(dev, "--remove", "--confirm", "dev")
	if strings.Contains(refused, "taken back") {
		t.Errorf("what was taken back is taken back again: %s", refused)
	}

	lab := extensiontest.NewMachine("lab", part).On(systems.Ubuntu().With(say()))
	project.Lay("Machinefile", []byte("words: []\n"), 0o644)
	if _, _, refused := apply(lab, "--remove", "--confirm", "lab"); !strings.HasSuffix(refused, "on lab: nothing to do") {
		t.Errorf("a machine whose record is empty had something taken back: %s", refused)
	}
	if len(lab.Ran) > 0 {
		t.Errorf("a machine no apply touched ran %q", lab.Ran)
	}
}

// invariant: on This Mac, named by no `--on`, a removal is confirmed by the name This Mac's first run gave it, and by
// no other: the command line does not know that name, so the core that opens This Mac matches it before any step.
func TestARemovalOnThisMacIsConfirmedByItsName(t *testing.T) {
	project := systemfake.NewFiles()
	project.Lay("Machinefile", []byte("words: [hello]\n"), 0o644)
	part := machinefile.Compose(project, []extension.Key{words}, nil)
	mac := extensiontest.NewMachine(extension.ThisMac, part).Called("macbook").On(systems.Ubuntu().With(say()))
	apply := func(args ...string) (int, string) {
		exit, _, refused := mac.Command(append([]string{"machinefile", "apply", "Machinefile", "--remove"}, args...)...)
		return exit, refused
	}
	if exit, refused := apply("--confirm", "lab"); exit != 2 || refused != "confirmation.mismatch: lab" {
		t.Errorf("This Mac's removal confirmed by another name: exit %d, refused %q", exit, refused)
	}
	if exit, refused := apply("--confirm", extension.ThisMac); exit != 2 || refused != "confirmation.mismatch: "+extension.ThisMac {
		t.Errorf("This Mac's removal confirmed by This Mac, though its first run named it: exit %d, refused %q", exit, refused)
	}
	if _, refused := apply("--confirm", "macbook"); !strings.HasPrefix(refused, "machinefile.unseen: ") {
		t.Fatalf("This Mac's removal confirmed by its name: %s", refused)
	}
	_, refused := apply("--confirm", "macbook")
	if exit, refused := apply("--confirm", "macbook", "--seen", shownDigest(t, refused)); exit != 0 {
		t.Fatalf("This Mac's removal, its plan seen: exit %d: %s", exit, refused)
	}
	if !slices.Equal(mac.Ran, []string{"say hello"}) {
		t.Errorf("ran %q", mac.Ran)
	}
}

// value: the apply as a surface other than the command line asks it, with a yes and no name.
func confirmedYes(part extension.Extension, machine extension.Machine) func(raw string) (any, error) {
	return func(raw string) (any, error) {
		for _, bound := range part.Calls {
			if handler := bound(machine); handler.Meta().Name == "machinefile.apply" {
				return handler.Invoke(confirmation.Given(context.Background()), json.RawMessage(raw), nil)
			}
		}
		return nil, nil
	}
}

// invariant: a step that fails stops the steps of its key after it, and every other key's steps still run; the key that
// failed is not recorded as applied, the others are.
func TestAFailedStepStopsItsKeyAndTheRestGoesOn(t *testing.T) {
	project := systemfake.NewFiles()
	project.Lay("Machinefile", []byte("chores: shout\nwords: [hi]\n"), 0o644)
	dev := extensiontest.NewMachine("dev", machinefile.Compose(project, []extension.Key{chores, words}, nil)).On(systems.Ubuntu().With(say()))
	_, _, refused := dev.Command("machinefile", "apply", "--on", "dev", "--yes", "Machinefile")
	exit, _, refused := dev.Command("machinefile", "apply", "--on", "dev", "--yes", "Machinefile", "--seen", shownDigest(t, refused))
	if want := "machinefile.step-failed: chores: say shout (exit 1); chores: 1 step(s) after it not run; 1 other step(s) ran"; exit != 1 || refused != want {
		t.Errorf("an apply with a step that fails: exit %d, refused %q; want 1 and %q", exit, refused, want)
	}
	if want := []string{"say shout", "say hi"}; !slices.Equal(dev.Ran, want) {
		t.Errorf("ran %q, want %q: the step after the failed one waits, the other key goes on", dev.Ran, want)
	}
	record, err := extension.HistoryOf[contract.Record](context.Background(), dev, contract.Applies)
	if err != nil || len(record) != 1 || string(record[0].Keys["words"]) != "[\"hi\"]" || record[0].Keys["chores"] != nil {
		t.Errorf("the record after a failed key: %+v, %v", record, err)
	}
}

// invariant: a plan reads one part of a machine's life, apply when none is named; a key planned in another is left out.
func TestAPlanReadsOnePhase(t *testing.T) {
	project := systemfake.NewFiles()
	project.Lay("Machinefile", []byte("baked: crust\nwords: [hi]\n"), 0o644)
	dev := extensiontest.NewMachine("dev", machinefile.Compose(project, []extension.Key{baked, words}, nil)).On(systems.Ubuntu().With(say()))
	for phase, want := range map[string][]contract.Step{
		"":      {{Key: "words", Does: "say hi", Run: "say hi"}},
		"apply": {{Key: "words", Does: "say hi", Run: "say hi"}},
		"image": {{Key: "baked", Does: "bake crust", Run: "say crust"}},
		"boot":  {},
	} {
		args := []string{"machinefile", "plan", "--on", "dev", "Machinefile"}
		if phase != "" {
			args = append(args, "--phase", phase)
		}
		exit, answered, refused := dev.Command(args...)
		var plan contract.Plan
		if exit != 0 || json.Unmarshal([]byte(answered), &plan) != nil || !slices.Equal(plan.Steps, want) {
			t.Errorf("the plan of phase %q: exit %d: %s %s; want %v", phase, exit, answered, refused, want)
		}
	}
}
