package specs_test

import (
	"context"
	"strings"
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	systemfake "spwn.sh/core/engine/system/specs/fake"
	"spwn.sh/core/extension"
	"spwn.sh/core/machine/machinefile"
	"spwn.sh/core/machine/machinefile/contract"
	"spwn.sh/specs/systems"
)

// value: a key of the proofs, under a name the brick has never heard of: it wants one word said on the machine.
var greeting = extension.KeyOf("greeting", func(_ context.Context, machine extension.Machine, wanted string) ([]extension.Step, error) {
	if wanted == "" {
		return nil, nil
	}
	return []extension.Step{{Does: "say " + wanted + " to " + machine.Name(), Run: []string{"say", wanted}}}, nil
})

var files = map[string]string{
	"Machinefile":   "greeting: hello\n",
	"quiet.yaml":    "greeting: ''\n",
	"loud.yaml":     "greeting: shout\n",
	"broken.yaml":   "greeting: [\n",
	"stranger.yaml": "greeting: hello\nmoat: deep\n",
	"wrong.yaml":    "greeting: [hello]\n",
}

const (
	noFile     = "machinefile.no-file: absent.yaml"
	unknownKey = "machinefile.unknown-key: moat"
	refused    = "machinefile.key-refused: greeting: json: cannot unmarshal array into Go value of type string"
	badFile    = "machinefile.bad-file: broken.yaml: "
	unreadable = "machinefile.unreadable: system.outside: ../Machinefile"
)

// invariant: every declared outcome of the two calls, once, through the command derived from their declaration, on
// machines held in memory, over the files of a project held behind the door: `dev` follows no file, `lab` follows `Machinefile`. What it answers is exact, but for the words of the YAML reader.
func TestEveryDeclaredOutcomeOfMachinefile(t *testing.T) {
	project := systemfake.NewFiles()
	for name, content := range files {
		project.Lay(name, []byte(content), 0o644)
	}
	part := machinefile.Compose(project, []extension.Key{greeting})
	system := systems.Ubuntu().With(say())
	dev := extensiontest.NewMachine("dev", part).On(system)
	outcomes := []struct {
		call     string
		outcome  string
		args     []string
		exit     int
		answered string
		refused  string
	}{
		{"machinefile.plan", "done", []string{"machinefile", "plan", "dev"}, 0,
			`{"machine":"dev","file":"Machinefile","steps":[{"key":"greeting","does":"say hello to dev","run":"say hello"}]}` + "\n", ""},
		{"machinefile.plan", "done, with nothing to do", []string{"machinefile", "plan", "dev", "--file", "quiet.yaml"}, 0,
			`{"machine":"dev","file":"quiet.yaml","steps":[]}` + "\n", ""},
		{"machinefile.plan", "machinefile.no-file", []string{"machinefile", "plan", "dev", "--file", "absent.yaml"}, 2, "", noFile},
		{"machinefile.plan", "machinefile.bad-file", []string{"machinefile", "plan", "dev", "--file", "broken.yaml"}, 2, "", badFile},
		{"machinefile.plan", "machinefile.unreadable", []string{"machinefile", "plan", "dev", "--file", "../Machinefile"}, 2, "", unreadable},
		{"machinefile.plan", "machinefile.unknown-key", []string{"machinefile", "plan", "dev", "--file", "stranger.yaml"}, 2, "", unknownKey},
		{"machinefile.plan", "machinefile.key-refused", []string{"machinefile", "plan", "dev", "--file", "wrong.yaml"}, 2, "", refused},

		{"machinefile.apply", "confirmation.needed", []string{"machinefile", "apply", "dev"}, 2, "",
			"confirmation.needed: the machine is changed as the plan of Machinefile lists"},
		{"machinefile.apply", "done", []string{"machinefile", "apply", "dev", "--yes"}, 0,
			`{"machine":"dev","file":"Machinefile","steps":[{"key":"greeting","does":"say hello to dev","output":"hello"}]}` + "\n", ""},
		{"machinefile.apply", "machinefile.no-file", []string{"machinefile", "apply", "dev", "--file", "absent.yaml", "--yes"}, 2, "", noFile},
		{"machinefile.apply", "machinefile.bad-file", []string{"machinefile", "apply", "dev", "--file", "broken.yaml", "--yes"}, 2, "", badFile},
		{"machinefile.apply", "machinefile.unreadable", []string{"machinefile", "apply", "dev", "--file", "../Machinefile", "--yes"}, 2, "", unreadable},
		{"machinefile.apply", "machinefile.unknown-key", []string{"machinefile", "apply", "dev", "--file", "stranger.yaml", "--yes"}, 2, "", unknownKey},
		{"machinefile.apply", "machinefile.key-refused", []string{"machinefile", "apply", "dev", "--file", "wrong.yaml", "--yes"}, 2, "", refused},
		{"machinefile.apply", "machinefile.step-failed", []string{"machinefile", "apply", "dev", "--file", "loud.yaml", "--yes"}, 1, "",
			"machinefile.step-failed: greeting: say shout to dev (exit 1)"},
		{"machinefile.apply", "machinefile.follows-another", []string{"machinefile", "apply", "lab", "--file", "quiet.yaml", "--yes"}, 2, "",
			"machinefile.follows-another: Machinefile"},
		{"machinefile.apply", "done, on a machine that follows the file it is given", []string{"machinefile", "apply", "lab", "--yes"}, 0,
			`{"machine":"lab","file":"Machinefile","steps":[{"key":"greeting","does":"say hello to lab","output":"hello"}]}` + "\n", ""},
	}
	lab := extensiontest.NewMachine("lab", part).On(system)
	if err := extension.Remember(context.Background(), lab, contract.Follows, contract.Followed{File: "Machinefile"}); err != nil {
		t.Fatal(err)
	}
	proven := map[string]bool{}
	for _, o := range outcomes {
		on := dev
		if o.args[2] == "lab" {
			on = lab
		}
		exit, answered, refused := on.Command(o.args...)
		tail := o.outcome == "machinefile.bad-file" && strings.HasPrefix(refused, badFile)
		if exit != o.exit || answered != o.answered || refused != o.refused && !tail {
			t.Errorf("%s, %s:\n exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q", o.call, o.outcome, exit, o.exit, answered, o.answered, refused, o.refused)
		}
		proven[o.call+" "+o.outcome] = true
	}
	if len(dev.Ran) != 2 || dev.Ran[0] != "say hello" || dev.Ran[1] != "say shout" {
		t.Errorf("a plan ran a command, or an apply ran more than its steps: %q", dev.Ran)
	}
	for _, bound := range part.Calls {
		meta := bound(nil).Meta()
		if !proven[meta.Name+" done"] {
			t.Errorf("%s has no specification of its success", meta.Name)
		}
		if meta.Confirms && !proven[meta.Name+" confirmation.needed"] {
			t.Errorf("%s changes a machine, and no specification proves it asks first", meta.Name)
		}
		for _, mode := range meta.Errors {
			if !proven[meta.Name+" "+string(mode.Code)] {
				t.Errorf("%s declares %s and no specification proves it", meta.Name, mode.Code)
			}
		}
	}
}

func TestTheBrickConformsToTheAPI(t *testing.T) {
	extensiontest.Conforms(t, machinefile.Compose(systemfake.NewFiles(), nil))
}
