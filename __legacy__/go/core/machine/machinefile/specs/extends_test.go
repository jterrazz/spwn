package specs_test

import (
	"encoding/json"
	"fmt"
	"slices"
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	systemfake "spwn.sh/core/engine/system/specs/fake"
	"spwn.sh/core/extension"
	"spwn.sh/core/machine/machinefile"
	"spwn.sh/core/machine/machinefile/contract"
	"spwn.sh/specs/systems"
)

// invariant: a file's own key is the one planned; a key it does not hold comes from the files it extends, a file that
// extends another giving it over that other, and two files neither of which extends the other give it alike or the
// chain is refused by both their names. A loop is refused around itself, a line deeper than eight files and a file it
// names that is not there are refused, and nothing of a refused chain is planned.
func TestAFileIsWhatItsChainOfFilesResolvesTo(t *testing.T) {
	project := systemfake.NewFiles()
	for name, content := range map[string]string{
		"base.yaml":  "greeting: base\nwords: [a]\n",
		"mid.yaml":   "extends: base.yaml\ngreeting: mid\n",
		"side.yaml":  "extends: base.yaml\n",
		"top.yaml":   "extends: [mid.yaml, side.yaml]\nwords: [b]\n",
		"same1.yaml": "greeting: same\n",
		"same2.yaml": "greeting: same\n",
		"alike.yaml": "extends: [same1.yaml, same2.yaml]\n",
		"left.yaml":  "greeting: left\n",
		"right.yaml": "greeting: right\n",
		"split.yaml": "extends: [left.yaml, right.yaml]\n",
		"l1.yaml":    "extends: l2.yaml\n",
		"l2.yaml":    "extends: l1.yaml\n",
		"lost.yaml":  "extends: gone.yaml\n",
		"odd.yaml":   "extends: {a: b}\n",
	} {
		project.Lay(name, []byte(content), 0o644)
	}
	for i := range 9 {
		project.Lay(fmt.Sprintf("d%d.yaml", i), fmt.Appendf(nil, "extends: d%d.yaml\n", i+1), 0o644)
	}
	project.Lay("d9.yaml", []byte("greeting: deep\n"), 0o644)
	dev := extensiontest.NewMachine("dev", machinefile.Compose(project, []extension.Key{greeting, words}, nil)).On(systems.Ubuntu().With(say()))
	for file, want := range map[string][]contract.Step{
		"top.yaml":   {{Key: "greeting", Does: "say mid to dev", Run: "say mid"}, {Key: "words", Does: "say b", Run: "say b"}},
		"alike.yaml": {{Key: "greeting", Does: "say same to dev", Run: "say same"}},
	} {
		exit, answered, refused := dev.Command("machinefile", "plan", "--on", "dev", file)
		var plan contract.Plan
		if exit != 0 || json.Unmarshal([]byte(answered), &plan) != nil || !slices.Equal(plan.Steps, want) {
			t.Errorf("the plan of %s: exit %d: %s %s; want %v", file, exit, answered, refused, want)
		}
	}
	for file, want := range map[string]string{
		"split.yaml": "machinefile.bad-extends: left.yaml and right.yaml give greeting differently, and neither extends the other",
		"l1.yaml":    "machinefile.bad-extends: a loop: l1.yaml -> l2.yaml -> l1.yaml",
		"d0.yaml":    "machinefile.bad-extends: d8.yaml: a line deeper than 8 files",
		"lost.yaml":  "machinefile.no-file: gone.yaml",
		"odd.yaml":   "machinefile.bad-file: odd.yaml: extends names a file of the project, or a list of them, by their paths",
	} {
		if exit, _, refused := dev.Command("machinefile", "plan", "--on", "dev", file); exit != 2 || refused != want {
			t.Errorf("the plan of %s: exit %d, refused %q; want 2 and %q", file, exit, refused, want)
		}
	}
	if len(dev.Ran) > 0 {
		t.Errorf("a plan ran %q", dev.Ran)
	}
}
