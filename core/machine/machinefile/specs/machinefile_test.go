package specs_test

import (
	"context"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	system "spwn.sh/core/engine/system/contract"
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

// value: a key of the proofs whose two steps are admin steps: it wants one program installed and held, as root.
var admin = extension.KeyOf("admin", func(_ context.Context, _ extension.Machine, wanted string) ([]extension.Step, error) {
	return []extension.Step{
		{Does: "install " + wanted + " as root", Run: []string{"apt-get", "install", wanted}, Root: true},
		{Does: "hold " + wanted + " as root", Run: []string{"apt-mark", "hold", wanted}, Root: true},
	}, nil
})

// value: the port of root of the proofs: it keeps what it was asked, refuses a plan that installs `refuse`, and
// cannot give back the rights of one that installed `keep`.
type held struct {
	asked [][]string
	ran   []string
	ended int
}

func (h *held) port(context.Context, extension.Machine) (system.RootPort, error) { return h, nil }

func (h *held) Authorize(_ context.Context, admin []system.Admin) (system.Authorized, error) {
	steps := make([]string, len(admin))
	for i, step := range admin {
		steps[i] = step.Does + " (" + strings.Join(append([]string{step.Command.Program}, step.Command.Args...), " ") + ")"
	}
	h.asked = append(h.asked, steps)
	if slices.Contains(steps, "admin: install refuse as root (apt-get install refuse)") {
		return nil, system.RootRefused.Of("the owner")
	}
	return h, nil
}

func (h *held) Run(_ context.Context, command system.Command) (system.Ran, error) {
	h.ran = append(h.ran, strings.Join(append([]string{command.Program}, command.Args...), " "))
	return system.Ran{Output: "as root"}, nil
}

func (h *held) End(context.Context) error {
	h.ended++
	if slices.Contains(h.ran, "apt-get install keep") {
		return system.RootKept.Of("/usr/bin/sudo")
	}
	return nil
}

var files = map[string]string{
	"admin.yaml":    "greeting: hello\nadmin: git\n",
	"refused.yaml":  "greeting: hello\nadmin: refuse\n",
	"kept.yaml":     "admin: keep\n",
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
	root := &held{}
	part := machinefile.Compose(project, []extension.Key{greeting, admin}, root.port)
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
		{"machinefile.plan", "done", []string{"machinefile", "plan", "--on", "dev"}, 0,
			`{"machine":"dev","file":"Machinefile","steps":[{"key":"greeting","does":"say hello to dev","run":"say hello"}]}` + "\n", ""},
		{"machinefile.plan", "done, with nothing to do", []string{"machinefile", "plan", "--on", "dev", "--file", "quiet.yaml"}, 0,
			`{"machine":"dev","file":"quiet.yaml","steps":[]}` + "\n", ""},
		{"machinefile.plan", "machinefile.no-file", []string{"machinefile", "plan", "--on", "dev", "--file", "absent.yaml"}, 2, "", noFile},
		{"machinefile.plan", "machinefile.bad-file", []string{"machinefile", "plan", "--on", "dev", "--file", "broken.yaml"}, 2, "", badFile},
		{"machinefile.plan", "machinefile.unreadable", []string{"machinefile", "plan", "--on", "dev", "--file", "../Machinefile"}, 2, "", unreadable},
		{"machinefile.plan", "machinefile.unknown-key", []string{"machinefile", "plan", "--on", "dev", "--file", "stranger.yaml"}, 2, "", unknownKey},
		{"machinefile.plan", "machinefile.key-refused", []string{"machinefile", "plan", "--on", "dev", "--file", "wrong.yaml"}, 2, "", refused},

		{"machinefile.apply", "confirmation.needed", []string{"machinefile", "apply", "--on", "dev"}, 2, "",
			"confirmation.needed: the machine is changed as the plan of Machinefile lists"},
		{"machinefile.apply", "done", []string{"machinefile", "apply", "--on", "dev", "--yes"}, 0,
			`{"machine":"dev","file":"Machinefile","steps":[{"key":"greeting","does":"say hello to dev","output":"hello"}]}` + "\n", ""},
		{"machinefile.apply", "machinefile.no-file", []string{"machinefile", "apply", "--on", "dev", "--file", "absent.yaml", "--yes"}, 2, "", noFile},
		{"machinefile.apply", "machinefile.bad-file", []string{"machinefile", "apply", "--on", "dev", "--file", "broken.yaml", "--yes"}, 2, "", badFile},
		{"machinefile.apply", "machinefile.unreadable", []string{"machinefile", "apply", "--on", "dev", "--file", "../Machinefile", "--yes"}, 2, "", unreadable},
		{"machinefile.apply", "machinefile.unknown-key", []string{"machinefile", "apply", "--on", "dev", "--file", "stranger.yaml", "--yes"}, 2, "", unknownKey},
		{"machinefile.apply", "machinefile.key-refused", []string{"machinefile", "apply", "--on", "dev", "--file", "wrong.yaml", "--yes"}, 2, "", refused},
		{"machinefile.apply", "machinefile.step-failed", []string{"machinefile", "apply", "--on", "dev", "--file", "loud.yaml", "--yes"}, 1, "",
			"machinefile.step-failed: greeting: say shout to dev (exit 1)"},
		{"machinefile.apply", "machinefile.follows-another", []string{"machinefile", "apply", "--on", "lab", "--file", "quiet.yaml", "--yes"}, 2, "",
			"machinefile.follows-another: Machinefile"},
		{"machinefile.apply", "done, on a machine that follows the file it is given", []string{"machinefile", "apply", "--on", "lab", "--yes"}, 0,
			`{"machine":"lab","file":"Machinefile","steps":[{"key":"greeting","does":"say hello to lab","output":"hello"}]}` + "\n", ""},

		{"machinefile.plan", "done, its admin steps named", []string{"machinefile", "plan", "--on", "dev", "--file", "admin.yaml"}, 0,
			`{"machine":"dev","file":"admin.yaml","steps":[{"key":"admin","does":"install git as root","run":"apt-get install git","root":true},{"key":"admin","does":"hold git as root","run":"apt-mark hold git","root":true},{"key":"greeting","does":"say hello to dev","run":"say hello"}]}` + "\n", ""},
		{"machinefile.apply", "done, its two admin steps asked for once", []string{"machinefile", "apply", "--on", "dev", "--file", "admin.yaml", "--yes"}, 0,
			`{"machine":"dev","file":"admin.yaml","steps":[{"key":"admin","does":"install git as root","output":"as root"},{"key":"admin","does":"hold git as root","output":"as root"},{"key":"greeting","does":"say hello to dev","output":"hello"}]}` + "\n", ""},
		{"machinefile.apply", "machinefile.root-refused", []string{"machinefile", "apply", "--on", "dev", "--file", "refused.yaml", "--yes"}, 2, "",
			"machinefile.root-refused: dev: system.root-refused: the owner"},
		{"machinefile.apply", "machinefile.root-kept", []string{"machinefile", "apply", "--on", "dev", "--file", "kept.yaml", "--yes"}, 1, "",
			"machinefile.root-kept: dev: system.root-kept: /usr/bin/sudo"},
	}
	lab := extensiontest.NewMachine("lab", part).On(system)
	if err := extension.Remember(context.Background(), lab, contract.Follows, contract.Followed{File: "Machinefile"}); err != nil {
		t.Fatal(err)
	}
	proven := map[string]bool{}
	for _, o := range outcomes {
		on := dev
		if o.args[3] == "lab" {
			on = lab
		}
		exit, answered, refused := on.Command(o.args...)
		tail := o.outcome == "machinefile.bad-file" && strings.HasPrefix(refused, badFile)
		if exit != o.exit || answered != o.answered || refused != o.refused && !tail {
			t.Errorf("%s, %s:\n exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q", o.call, o.outcome, exit, o.exit, answered, o.answered, refused, o.refused)
		}
		proven[o.call+" "+o.outcome] = true
	}
	if !slices.Equal(dev.Ran, []string{"say hello", "say shout", "say hello"}) {
		t.Errorf("a plan ran a command, an apply ran more than its steps, or a refused one ran any: %q", dev.Ran)
	}
	asked := [][]string{
		{"admin: install git as root (apt-get install git)", "admin: hold git as root (apt-mark hold git)"},
		{"admin: install refuse as root (apt-get install refuse)", "admin: hold refuse as root (apt-mark hold refuse)"},
		{"admin: install keep as root (apt-get install keep)", "admin: hold keep as root (apt-mark hold keep)"},
	}
	if !slices.EqualFunc(root.asked, asked, slices.Equal) {
		t.Errorf("the rights were asked for %q, want once per apply with admin steps, naming them all: %q", root.asked, asked)
	}
	if want := []string{"apt-get install git", "apt-mark hold git", "apt-get install keep", "apt-mark hold keep"}; !slices.Equal(root.ran, want) || root.ended != 2 {
		t.Errorf("ran as root %q and ended %d times, want %q and 2", root.ran, root.ended, want)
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
	extensiontest.Conforms(t, machinefile.Compose(systemfake.NewFiles(), nil, nil))
}
