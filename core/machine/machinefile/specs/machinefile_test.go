package specs_test

import (
	"context"
	"os"
	"path/filepath"
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/core/extension"
	"spwn.sh/core/machine/machinefile"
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
	noFile     = "error: machinefile.no-file: absent.yaml\n  the project holds no file of that name\n  repair: write the file, or name another with --file\n"
	unknownKey = "error: machinefile.unknown-key: moat\n  nothing in this build owns that key, so the whole file is refused and nothing was planned\n  repair: run `engine extensions` to read the keys this build holds, then remove the key or use a build that holds its owner\n"
	refused    = "error: machinefile.key-refused: greeting: json: cannot unmarshal array into Go value of type string\n  the owner of the key did not accept what the file declares under it\n  repair: write under the key the document its owner reads\n"
	badFile    = "\n  the file is not a document of keys\n  repair: write it as YAML, one top-level key per thing the machine should have\n"
)

// invariant: every declared outcome of the two calls, once, through the command derived from their declaration, on
// a machine held in memory, over real files. The streams are exact, but for the words of the YAML reader.
func TestEveryDeclaredOutcomeOfMachinefile(t *testing.T) {
	project := t.TempDir()
	for name, content := range files {
		if err := os.WriteFile(filepath.Join(project, name), []byte(content), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	part := machinefile.Compose(project, []extension.Key{greeting})
	dev := extensiontest.NewMachine("dev", part).Answer("hello\n", 0, "say", "hello")
	outcomes := []struct {
		call    string
		outcome string
		args    []string
		exit    int
		stdout  string
		stderr  string
	}{
		{"machinefile.plan", "done", []string{"machinefile", "plan", "dev"}, 0, "machine: dev\nfile: Machinefile\ngreeting  say hello to dev  say hello\n", ""},
		{"machinefile.plan", "done, as a document", []string{"machinefile", "plan", "dev", "--json"}, 0,
			`{"machine":"dev","file":"Machinefile","steps":[{"key":"greeting","does":"say hello to dev","run":"say hello"}]}` + "\n", ""},
		{"machinefile.plan", "done, with nothing to do", []string{"machinefile", "plan", "dev", "--file", "quiet.yaml", "--json"}, 0,
			`{"machine":"dev","file":"quiet.yaml","steps":[]}` + "\n", ""},
		{"machinefile.plan", "machinefile.no-file", []string{"machinefile", "plan", "dev", "--file", "absent.yaml"}, 2, "", noFile},
		{"machinefile.plan", "machinefile.bad-file", []string{"machinefile", "plan", "dev", "--file", "broken.yaml"}, 2, "", badFile},
		{"machinefile.plan", "machinefile.unknown-key", []string{"machinefile", "plan", "dev", "--file", "stranger.yaml"}, 2, "", unknownKey},
		{"machinefile.plan", "machinefile.key-refused", []string{"machinefile", "plan", "dev", "--file", "wrong.yaml"}, 2, "", refused},

		{"machinefile.apply", "confirmation.needed", []string{"machinefile", "apply", "dev"}, 2, "",
			"error: confirmation.needed: the machine is changed as the plan of Machinefile lists\n  the call destroys what is named above, and nothing confirmed it\n  repair: read what is lost, then run it again with --yes\n"},
		{"machinefile.apply", "done", []string{"machinefile", "apply", "dev", "--yes"}, 0, "machine: dev\nfile: Machinefile\ngreeting  say hello to dev  hello\n", ""},
		{"machinefile.apply", "machinefile.no-file", []string{"machinefile", "apply", "dev", "--file", "absent.yaml", "--yes"}, 2, "", noFile},
		{"machinefile.apply", "machinefile.bad-file", []string{"machinefile", "apply", "dev", "--file", "broken.yaml", "--yes"}, 2, "", badFile},
		{"machinefile.apply", "machinefile.unknown-key", []string{"machinefile", "apply", "dev", "--file", "stranger.yaml", "--yes"}, 2, "", unknownKey},
		{"machinefile.apply", "machinefile.key-refused", []string{"machinefile", "apply", "dev", "--file", "wrong.yaml", "--yes"}, 2, "", refused},
		{"machinefile.apply", "machinefile.step-failed", []string{"machinefile", "apply", "dev", "--file", "loud.yaml", "--yes"}, 1, "",
			"error: machinefile.step-failed: greeting: say shout to dev (exit 127)\n  a step did not succeed on the machine; the steps after it were not run\n  repair: read what the step answered, repair it on the machine, then plan again\n"},
	}
	proven := map[string]bool{}
	for _, o := range outcomes {
		exit, stdout, stderr := dev.Command(o.args...)
		tail := o.outcome == "machinefile.bad-file" && len(stderr) > len(badFile) && stderr[len(stderr)-len(badFile):] == badFile
		if exit != o.exit || stdout != o.stdout || stderr != o.stderr && !tail {
			t.Errorf("%s, %s:\n exit %d, want %d\n stdout %q\n   want %q\n stderr %q\n   want %q", o.call, o.outcome, exit, o.exit, stdout, o.stdout, stderr, o.stderr)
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
	extensiontest.Conforms(t, machinefile.Compose(t.TempDir(), nil))
}
