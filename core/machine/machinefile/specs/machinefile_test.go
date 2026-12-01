package specs_test

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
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
// Asked to update, it moves the word as far as it goes: it says it again.
var greeting = func() extension.Key {
	key := extension.KeyOf("greeting", func(_ context.Context, machine extension.Machine, wanted string) ([]extension.Step, error) {
		if wanted == "" {
			return nil, nil
		}
		return []extension.Step{extension.Writes("say "+wanted+" to "+machine.Name(), []string{"say", wanted})}, nil
	})
	key.Update = extension.KeyOf("greeting", func(_ context.Context, machine extension.Machine, wanted string) ([]extension.Step, error) {
		if wanted == "" {
			return nil, nil
		}
		return []extension.Step{extension.Writes("move "+wanted+" on "+machine.Name(), []string{"say", wanted})}, nil
	}).Plan
	return key
}()

// value: a key of the proofs whose two steps are admin steps: it wants one program installed and held, as root.
// Asked to update, it moves the program by the same two steps.
var admin = func() extension.Key {
	key := extension.KeyOf("admin", func(_ context.Context, _ extension.Machine, wanted string) ([]extension.Step, error) {
		return []extension.Step{
			extension.Writes("install "+wanted+" as root", []string{"apt-get", "install", wanted}, "/usr/bin/"+wanted).AsRoot(),
			extension.WritesUnknown("hold "+wanted+" as root", []string{"apt-mark", "hold", wanted}, "apt says no file").AsRoot(),
		}, nil
	})
	key.Update = key.Plan
	return key
}()

// value: a key of the proofs whose document is a list of names, a name alone or a name with what it wants: it plans
// nothing.
var tools = extension.KeyOf("tools", func(context.Context, extension.Machine, []any) ([]extension.Step, error) { return nil, nil })

// value: the port of root of the proofs: it keeps what it was asked, refuses a plan that installs `refuse`, and
// cannot give back the rights of one that installed `keep`. Told to, it acts the moment it authorizes.
type held struct {
	asked      [][]string
	ran        []string
	ended      int
	authorized func()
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
	if h.authorized != nil {
		h.authorized()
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
	"loops.yaml":    "loop: [a]\nring: [b]\n",
	"left.yaml":     "greeting: left\n",
	"right.yaml":    "greeting: right\n",
	"split.yaml":    "extends: [left.yaml, right.yaml]\n",
	"child.yaml":    "extends: Machinefile\nadmin: git\n",
	"tools.yaml":    "extends: Machinefile\ntools:\n  - git\n  - node: {version: '^22', global: [pnpm]}\n",
}

const split = "machinefile.bad-extends: left.yaml and right.yaml give greeting differently, and neither extends the other"

// value: two keys of the proofs that wait on each other.
var looping = []extension.Key{extension.KeyOf("loop", saying).After("ring"), extension.KeyOf("ring", saying).After("loop")}

const loop = "machinefile.waits-on-itself: loop -> ring -> loop"

const (
	noFile     = "machinefile.no-file: absent.yaml"
	unknownKey = "machinefile.unknown-key: moat"
	refused    = "machinefile.key-refused: greeting: json: cannot unmarshal array into Go value of type string"
	badFile    = "machinefile.bad-file: broken.yaml: "
	unreadable = "machinefile.unreadable: system.outside: ../Machinefile"
)

// value: the digest of a plan as the brick must name it, written here again from the steps so a plan that changes in
// any word changes it: the first 8 bytes of the SHA-256 of the machine, the file and the steps as JSON.
func digest(machine, file string, steps ...contract.Step) string {
	if steps == nil {
		steps = []contract.Step{}
	}
	written, _ := json.Marshal(struct {
		Machine string          `json:"machine"`
		File    string          `json:"file"`
		Steps   []contract.Step `json:"steps"`
	}{machine, file, steps})
	sum := sha256.Sum256(written)
	return hex.EncodeToString(sum[:8])
}

// value: the two admin steps the key `admin` plans for one program, as a plan shows them.
func rooted(program string) []contract.Step {
	return []contract.Step{
		{Key: "admin", Does: "install " + program + " as root", Run: "apt-get install " + program, Root: true},
		{Key: "admin", Does: "hold " + program + " as root", Run: "apt-mark hold " + program, Root: true},
	}
}

// invariant: every declared outcome of the five calls, once, through the command derived from their declaration, on
// machines held in memory, over the files of a project held behind the door: `dev` follows no file, `lab` follows
// `Machinefile`, `fen` is made to follow one and to stop. What it answers is exact, but for the words of the YAML reader.
func TestEveryDeclaredOutcomeOfMachinefile(t *testing.T) {
	project := systemfake.NewFiles()
	for name, content := range files {
		project.Lay(name, []byte(content), 0o644)
	}
	root := &held{}
	part := machinefile.Compose(project, append([]extension.Key{greeting, admin, tools}, looping...), root.port)
	system := systems.Ubuntu().With(say())
	dev := extensiontest.NewMachine("dev", part).On(system)
	hello := func(machine string) contract.Step {
		return contract.Step{Key: "greeting", Does: "say hello to " + machine, Run: "say hello"}
	}
	git := append(rooted("git"), hello("dev"))
	seen := digest("dev", "Machinefile", hello("dev"))
	loud := digest("dev", "loud.yaml", contract.Step{Key: "greeting", Does: "say shout to dev", Run: "say shout"})
	moved := digest("dev", "Machinefile", contract.Step{Key: "greeting", Does: "move hello on dev", Run: "say hello"})
	louder := digest("dev", "loud.yaml", contract.Step{Key: "greeting", Does: "move shout on dev", Run: "say shout"})
	outcomes := []struct {
		call     string
		outcome  string
		args     []string
		exit     int
		answered string
		refused  string
	}{
		{"machinefile.plan", "done", []string{"machinefile", "plan", "--on", "lab"}, 0,
			`{"machine":"lab","file":"Machinefile","steps":[{"key":"greeting","does":"say hello to lab","run":"say hello"}],"digest":"` + digest("lab", "Machinefile", hello("lab")) + `"}` + "\n", ""},
		{"machinefile.plan", "done, with nothing to do", []string{"machinefile", "plan", "--on", "dev", "quiet.yaml"}, 0,
			`{"machine":"dev","file":"quiet.yaml","steps":[],"digest":"` + digest("dev", "quiet.yaml") + `"}` + "\n", ""},
		{"machinefile.plan", "machinefile.follows-none", []string{"machinefile", "plan", "--on", "dev"}, 2, "", "machinefile.follows-none: dev"},
		{"machinefile.plan", "machinefile.no-file", []string{"machinefile", "plan", "--on", "dev", "absent.yaml"}, 2, "", noFile},
		{"machinefile.plan", "machinefile.bad-file", []string{"machinefile", "plan", "--on", "dev", "broken.yaml"}, 2, "", badFile},
		{"machinefile.plan", "machinefile.unreadable", []string{"machinefile", "plan", "--on", "dev", "../Machinefile"}, 2, "", unreadable},
		{"machinefile.plan", "machinefile.unknown-key", []string{"machinefile", "plan", "--on", "dev", "stranger.yaml"}, 2, "", unknownKey},
		{"machinefile.plan", "machinefile.key-refused", []string{"machinefile", "plan", "--on", "dev", "wrong.yaml"}, 2, "", refused},
		{"machinefile.plan", "machinefile.bad-phase", []string{"machinefile", "plan", "--on", "dev", "Machinefile", "--phase", "dusk"}, 2, "", "machinefile.bad-phase: dusk"},
		{"machinefile.apply", "machinefile.bad-phase", []string{"machinefile", "apply", "--on", "dev", "Machinefile", "--phase", "dusk", "--yes"}, 2, "", "machinefile.bad-phase: dusk"},
		{"machinefile.plan", "machinefile.waits-on-itself", []string{"machinefile", "plan", "--on", "dev", "loops.yaml"}, 1, "", loop},
		{"machinefile.apply", "machinefile.waits-on-itself", []string{"machinefile", "apply", "--on", "dev", "loops.yaml", "--yes"}, 1, "", loop},
		{"machinefile.diff", "machinefile.waits-on-itself", []string{"machinefile", "diff", "--on", "dev", "loops.yaml"}, 1, "", loop},
		{"machinefile.plan", "machinefile.bad-extends", []string{"machinefile", "plan", "--on", "dev", "split.yaml"}, 2, "", split},
		{"machinefile.apply", "machinefile.bad-extends", []string{"machinefile", "apply", "--on", "dev", "split.yaml", "--yes"}, 2, "", split},
		{"machinefile.diff", "machinefile.bad-extends", []string{"machinefile", "diff", "--on", "dev", "split.yaml"}, 2, "", split},
		{"machinefile.follow", "machinefile.bad-extends", []string{"machinefile", "follow", "--on", "fen", "split.yaml"}, 2, "", split},

		{"machinefile.explain", "done", []string{"machinefile", "explain", "--on", "dev", "--file", "child.yaml"}, 0,
			`{"machine":"dev","file":"child.yaml","values":[{"key":"admin","value":"git","from":"child.yaml"},{"key":"greeting","value":"hello","from":"Machinefile"}]}` + "\n", ""},
		{"machinefile.explain", "done, one key of the file followed", []string{"machinefile", "explain", "--on", "lab", "greeting"}, 0,
			`{"machine":"lab","file":"Machinefile","values":[{"key":"greeting","value":"hello","from":"Machinefile"}]}` + "\n", ""},
		{"machinefile.explain", "machinefile.no-key", []string{"machinefile", "explain", "--on", "lab", "moat"}, 2, "", "machinefile.no-key: moat"},
		{"machinefile.explain", "done, a name of a list below a key", []string{"machinefile", "explain", "--on", "dev", "tools.git", "--file", "tools.yaml"}, 0,
			`{"machine":"dev","file":"tools.yaml","values":[{"key":"tools.git","value":"git","from":"tools.yaml"}]}` + "\n", ""},
		{"machinefile.explain", "done, a name and everything under it", []string{"machinefile", "explain", "--on", "dev", "tools.node", "--file", "tools.yaml"}, 0,
			`{"machine":"dev","file":"tools.yaml","values":[{"key":"tools.node","value":{"global":["pnpm"],"version":"^22"},"from":"tools.yaml"}]}` + "\n", ""},
		{"machinefile.explain", "done, a path through a mapping", []string{"machinefile", "explain", "--on", "dev", "tools.node.version", "--file", "tools.yaml"}, 0,
			`{"machine":"dev","file":"tools.yaml","values":[{"key":"tools.node.version","value":"^22","from":"tools.yaml"}]}` + "\n", ""},
		{"machinefile.explain", "machinefile.no-key, a path the key does not hold", []string{"machinefile", "explain", "--on", "dev", "tools.rust", "--file", "tools.yaml"}, 2, "", "machinefile.no-key: tools.rust"},
		{"machinefile.explain", "machinefile.no-key, a path below a text", []string{"machinefile", "explain", "--on", "dev", "greeting.hello", "--file", "tools.yaml"}, 2, "", "machinefile.no-key: greeting.hello"},
		{"machinefile.explain", "machinefile.follows-none", []string{"machinefile", "explain", "--on", "dev"}, 2, "", "machinefile.follows-none: dev"},
		{"machinefile.explain", "machinefile.no-file", []string{"machinefile", "explain", "--on", "dev", "--file", "absent.yaml"}, 2, "", noFile},
		{"machinefile.explain", "machinefile.bad-file", []string{"machinefile", "explain", "--on", "dev", "--file", "broken.yaml"}, 2, "", badFile},
		{"machinefile.explain", "machinefile.unreadable", []string{"machinefile", "explain", "--on", "dev", "--file", "../Machinefile"}, 2, "", unreadable},
		{"machinefile.explain", "machinefile.bad-extends", []string{"machinefile", "explain", "--on", "dev", "--file", "split.yaml"}, 2, "", split},

		{"machinefile.apply", "confirmation.needed", []string{"machinefile", "apply", "--on", "dev", "Machinefile", "--seen", seen}, 2, "",
			"confirmation.needed: the machine is changed by the plan " + seen + " of Machinefile, and by nothing else"},
		{"machinefile.apply", "confirmation.needed, no plan named", []string{"machinefile", "apply", "--on", "dev", "Machinefile"}, 2, "",
			"confirmation.needed: nothing yet: the plan of Machinefile is shown first, with its digest, and only that plan runs, given back with --seen"},
		{"machinefile.apply", "machinefile.unseen", []string{"machinefile", "apply", "--on", "dev", "Machinefile", "--yes"}, 2, "",
			"machinefile.unseen: " + seen + ", the plan of Machinefile on dev: greeting: say hello to dev (say hello)"},
		{"machinefile.apply", "done", []string{"machinefile", "apply", "--on", "dev", "Machinefile", "--seen", seen, "--yes"}, 0,
			`{"machine":"dev","file":"Machinefile","steps":[{"key":"greeting","does":"say hello to dev","output":"hello"}],"digest":"` + seen + `"}` + "\n", ""},
		{"machinefile.apply", "machinefile.plan-changed", []string{"machinefile", "apply", "--on", "dev", "loud.yaml", "--seen", seen, "--yes"}, 2, "",
			"machinefile.plan-changed: " + seen},
		{"machinefile.apply", "machinefile.follows-none", []string{"machinefile", "apply", "--on", "dev", "--yes"}, 2, "", "machinefile.follows-none: dev"},
		{"machinefile.apply", "machinefile.no-file", []string{"machinefile", "apply", "--on", "dev", "absent.yaml", "--yes"}, 2, "", noFile},
		{"machinefile.apply", "machinefile.bad-file", []string{"machinefile", "apply", "--on", "dev", "broken.yaml", "--yes"}, 2, "", badFile},
		{"machinefile.apply", "machinefile.unreadable", []string{"machinefile", "apply", "--on", "dev", "../Machinefile", "--yes"}, 2, "", unreadable},
		{"machinefile.apply", "machinefile.unknown-key", []string{"machinefile", "apply", "--on", "dev", "stranger.yaml", "--yes"}, 2, "", unknownKey},
		{"machinefile.apply", "machinefile.key-refused", []string{"machinefile", "apply", "--on", "dev", "wrong.yaml", "--yes"}, 2, "", refused},
		{"machinefile.apply", "machinefile.step-failed", []string{"machinefile", "apply", "--on", "dev", "loud.yaml", "--seen", loud, "--yes"}, 1, "",
			"machinefile.step-failed: greeting: say shout to dev (exit 1)"},
		{"machinefile.apply", "machinefile.follows-another", []string{"machinefile", "apply", "--on", "lab", "quiet.yaml", "--yes"}, 2, "",
			"machinefile.follows-another: Machinefile"},
		{"machinefile.apply", "done, on a machine that follows the file it is given", []string{"machinefile", "apply", "--on", "lab", "--seen", digest("lab", "Machinefile", hello("lab")), "--yes"}, 0,
			`{"machine":"lab","file":"Machinefile","steps":[{"key":"greeting","does":"say hello to lab","output":"hello"}],"digest":"` + digest("lab", "Machinefile", hello("lab")) + `"}` + "\n", ""},

		{"machinefile.plan", "done, its admin steps named", []string{"machinefile", "plan", "--on", "dev", "admin.yaml"}, 0,
			`{"machine":"dev","file":"admin.yaml","steps":[{"key":"admin","does":"install git as root","run":"apt-get install git","root":true},{"key":"admin","does":"hold git as root","run":"apt-mark hold git","root":true},{"key":"greeting","does":"say hello to dev","run":"say hello"}],"digest":"` + digest("dev", "admin.yaml", git...) + `"}` + "\n", ""},
		{"machinefile.apply", "done, its two admin steps asked for once", []string{"machinefile", "apply", "--on", "dev", "admin.yaml", "--seen", digest("dev", "admin.yaml", git...), "--yes"}, 0,
			`{"machine":"dev","file":"admin.yaml","steps":[{"key":"admin","does":"install git as root","output":"as root"},{"key":"admin","does":"hold git as root","output":"as root"},{"key":"greeting","does":"say hello to dev","output":"hello"}],"digest":"` + digest("dev", "admin.yaml", git...) + `"}` + "\n", ""},
		{"machinefile.apply", "machinefile.root-refused", []string{"machinefile", "apply", "--on", "dev", "refused.yaml", "--seen", digest("dev", "refused.yaml", append(rooted("refuse"), hello("dev"))...), "--yes"}, 2, "",
			"machinefile.root-refused: dev: system.root-refused: the owner"},
		{"machinefile.apply", "machinefile.root-kept", []string{"machinefile", "apply", "--on", "dev", "kept.yaml", "--seen", digest("dev", "kept.yaml", rooted("keep")...), "--yes"}, 1, "",
			"machinefile.root-kept: dev: system.root-kept: /usr/bin/sudo"},

		{"machinefile.diff", "done", []string{"machinefile", "diff", "--on", "lab"}, 0,
			`{"machine":"lab","file":"Machinefile","rows":[{"key":"greeting","state":"changed","steps":[{"key":"greeting","does":"say hello to lab","run":"say hello"}]}]}` + "\n", ""},
		{"machinefile.diff", "done, a key present", []string{"machinefile", "diff", "--on", "dev", "quiet.yaml"}, 0,
			`{"machine":"dev","file":"quiet.yaml","rows":[{"key":"greeting","state":"present"}]}` + "\n", ""},
		{"machinefile.diff", "done, with the files", []string{"machinefile", "diff", "--on", "dev", "admin.yaml", "--files"}, 0,
			`{"machine":"dev","file":"admin.yaml","rows":[{"key":"admin","state":"changed","steps":[{"key":"admin","does":"install git as root","run":"apt-get install git","root":true},{"key":"admin","does":"hold git as root","run":"apt-mark hold git","root":true}],"writes":[{"does":"install git as root","files":["/usr/bin/git"]},{"does":"hold git as root","unknown":"apt says no file"}]},{"key":"greeting","state":"changed","steps":[{"key":"greeting","does":"say hello to dev","run":"say hello"}],"writes":[{"does":"say hello to dev"}]}]}` + "\n", ""},
		{"machinefile.diff", "machinefile.follows-none", []string{"machinefile", "diff", "--on", "dev"}, 2, "", "machinefile.follows-none: dev"},
		{"machinefile.diff", "machinefile.no-file", []string{"machinefile", "diff", "--on", "dev", "absent.yaml"}, 2, "", noFile},
		{"machinefile.diff", "machinefile.bad-file", []string{"machinefile", "diff", "--on", "dev", "broken.yaml"}, 2, "", badFile},
		{"machinefile.diff", "machinefile.unreadable", []string{"machinefile", "diff", "--on", "dev", "../Machinefile"}, 2, "", unreadable},
		{"machinefile.diff", "machinefile.unknown-key", []string{"machinefile", "diff", "--on", "dev", "stranger.yaml"}, 2, "", unknownKey},
		{"machinefile.diff", "machinefile.key-refused", []string{"machinefile", "diff", "--on", "dev", "wrong.yaml"}, 2, "", refused},

		{"machinefile.follow", "machinefile.no-file", []string{"machinefile", "follow", "--on", "fen", "absent.yaml"}, 2, "", noFile},
		{"machinefile.follow", "machinefile.bad-file", []string{"machinefile", "follow", "--on", "fen", "broken.yaml"}, 2, "", badFile},
		{"machinefile.follow", "machinefile.unreadable", []string{"machinefile", "follow", "--on", "fen", "../Machinefile"}, 2, "", unreadable},
		{"machinefile.follow", "machinefile.unknown-key", []string{"machinefile", "follow", "--on", "fen", "stranger.yaml"}, 2, "", unknownKey},
		{"machinefile.plan", "machinefile.follows-none, after every refused follow", []string{"machinefile", "plan", "--on", "fen"}, 2, "", "machinefile.follows-none: fen"},
		{"machinefile.follow", "done", []string{"machinefile", "follow", "--on", "fen", "quiet.yaml"}, 0, `{"machine":"fen","file":"quiet.yaml","was":""}` + "\n", ""},
		{"machinefile.list", "done", []string{"machinefile", "list", "--on", "fen"}, 0,
			`{"machine":"fen","files":[{"file":"quiet.yaml","source":"project","matches":true}]}` + "\n", ""},
		{"machinefile.list", "done, a file the machine does not match", []string{"machinefile", "list", "--on", "lab"}, 0,
			`{"machine":"lab","files":[{"file":"Machinefile","source":"project","matches":false}]}` + "\n", ""},
		{"machinefile.list", "done, following none", []string{"machinefile", "list", "--on", "dev"}, 0, `{"machine":"dev","files":[]}` + "\n", ""},
		{"machinefile.follow", "done, from another file", []string{"machinefile", "follow", "--on", "fen", "Machinefile"}, 0, `{"machine":"fen","file":"Machinefile","was":"quiet.yaml"}` + "\n", ""},
		{"machinefile.follow", "machinefile.bad-nightly", []string{"machinefile", "follow", "--on", "fen", "Machinefile", "--nightly", "25:00"}, 2, "", "machinefile.bad-nightly: 25:00"},
		{"machinefile.follow", "machinefile.bad-nightly, both", []string{"machinefile", "follow", "--on", "fen", "Machinefile", "--nightly", "03:00", "--no-nightly"}, 2, "", "machinefile.bad-nightly: --nightly 03:00 --no-nightly"},
		{"machinefile.follow", "machinefile.nightly-released", []string{"machinefile", "follow", "--on", "old", "Machinefile", "--nightly", "03:00"}, 2, "", "machinefile.nightly-released: old"},
		{"machinefile.follow", "done, nightly", []string{"machinefile", "follow", "--on", "fen", "Machinefile", "--nightly", "03:00"}, 0, `{"machine":"fen","file":"Machinefile","was":"Machinefile","nightly":"03:00"}` + "\n", ""},
		{"machinefile.follow", "done, the hour unchanged", []string{"machinefile", "follow", "--on", "fen", "Machinefile"}, 0, `{"machine":"fen","file":"Machinefile","was":"Machinefile","nightly":"03:00"}` + "\n", ""},
		{"machinefile.follow", "done, no nightly", []string{"machinefile", "follow", "--on", "fen", "Machinefile", "--no-nightly"}, 0, `{"machine":"fen","file":"Machinefile","was":"Machinefile"}` + "\n", ""},
		{"machinefile.plan", "done, of the file followed", []string{"machinefile", "plan", "--on", "fen"}, 0,
			`{"machine":"fen","file":"Machinefile","steps":[{"key":"greeting","does":"say hello to fen","run":"say hello"}],"digest":"` + digest("fen", "Machinefile", hello("fen")) + `"}` + "\n", ""},
		{"machinefile.unfollow", "confirmation.needed", []string{"machinefile", "unfollow", "--on", "fen"}, 2, "",
			"confirmation.needed: the machine is no longer brought to what its file says; nothing installed is removed"},
		{"machinefile.unfollow", "done", []string{"machinefile", "unfollow", "--on", "fen", "--yes"}, 0, `{"machine":"fen","file":"","was":"Machinefile"}` + "\n", ""},
		{"machinefile.unfollow", "done, following none", []string{"machinefile", "unfollow", "--on", "fen", "--yes"}, 0, `{"machine":"fen","file":"","was":""}` + "\n", ""},
		{"machinefile.plan", "machinefile.follows-none, once unfollowed", []string{"machinefile", "plan", "--on", "fen"}, 2, "", "machinefile.follows-none: fen"},

		{"machinefile.validate", "done", []string{"machinefile", "validate", "--on", "fen", "Machinefile", "stranger.yaml", "wrong.yaml", "absent.yaml"}, 0,
			`{"valid":false,"files":[{"file":"Machinefile","refused":[]},` +
				`{"file":"stranger.yaml","refused":[{"place":"moat","says":"nothing in this build owns that key, so the whole file is refused and nothing was planned","write":"run ` + "`extensions list`" + ` to read the keys this build holds, then remove the key or use a build that holds its owner"}]},` +
				`{"file":"wrong.yaml","refused":[{"place":"greeting","says":"json: cannot unmarshal array into Go value of type string","write":"write under the key the document its owner reads"}]},` +
				`{"file":"absent.yaml","refused":[{"place":"","says":"machinefile.no-file: absent.yaml","write":"write the file, or name another"}]}]}` + "\n", ""},
		{"machinefile.validate", "done, every file valid", []string{"machinefile", "validate", "--on", "fen", "Machinefile", "admin.yaml"}, 0,
			`{"valid":true,"files":[{"file":"Machinefile","refused":[]},{"file":"admin.yaml","refused":[]}]}` + "\n", ""},

		{"machinefile.update", "confirmation.needed", []string{"machinefile", "update", "--on", "dev", "Machinefile", "--seen", moved}, 2, "",
			"confirmation.needed: the machine is changed by the update " + moved + " of Machinefile, and by nothing else; the file is not written"},
		{"machinefile.update", "machinefile.unseen", []string{"machinefile", "update", "--on", "dev", "Machinefile", "--yes"}, 2, "",
			"machinefile.unseen: " + moved + ", the update of Machinefile on dev: greeting: move hello on dev (say hello)"},
		{"machinefile.update", "done", []string{"machinefile", "update", "--on", "dev", "Machinefile", "--seen", moved, "--yes"}, 0,
			`{"machine":"dev","file":"Machinefile","steps":[{"key":"greeting","does":"move hello on dev","output":"hello"}],"digest":"` + moved + `"}` + "\n", ""},
		{"machinefile.update", "done, with nothing that moves", []string{"machinefile", "update", "--on", "dev", "quiet.yaml", "--seen", digest("dev", "quiet.yaml"), "--yes"}, 0,
			`{"machine":"dev","file":"quiet.yaml","steps":[],"digest":"` + digest("dev", "quiet.yaml") + `"}` + "\n", ""},
		{"machinefile.update", "machinefile.plan-changed", []string{"machinefile", "update", "--on", "dev", "loud.yaml", "--seen", moved, "--yes"}, 2, "",
			"machinefile.plan-changed: " + moved},
		{"machinefile.update", "machinefile.step-failed", []string{"machinefile", "update", "--on", "dev", "loud.yaml", "--seen", louder, "--yes"}, 1, "",
			"machinefile.step-failed: greeting: move shout on dev (exit 1)"},
		{"machinefile.update", "machinefile.follows-none", []string{"machinefile", "update", "--on", "dev", "--yes"}, 2, "", "machinefile.follows-none: dev"},
		{"machinefile.update", "machinefile.follows-another", []string{"machinefile", "update", "--on", "lab", "quiet.yaml", "--yes"}, 2, "",
			"machinefile.follows-another: Machinefile"},
		{"machinefile.update", "machinefile.no-file", []string{"machinefile", "update", "--on", "dev", "absent.yaml", "--yes"}, 2, "", noFile},
		{"machinefile.update", "machinefile.bad-file", []string{"machinefile", "update", "--on", "dev", "broken.yaml", "--yes"}, 2, "", badFile},
		{"machinefile.update", "machinefile.unreadable", []string{"machinefile", "update", "--on", "dev", "../Machinefile", "--yes"}, 2, "", unreadable},
		{"machinefile.update", "machinefile.unknown-key", []string{"machinefile", "update", "--on", "dev", "stranger.yaml", "--yes"}, 2, "", unknownKey},
		{"machinefile.update", "machinefile.key-refused", []string{"machinefile", "update", "--on", "dev", "wrong.yaml", "--yes"}, 2, "", refused},
		{"machinefile.update", "machinefile.waits-on-itself", []string{"machinefile", "update", "--on", "dev", "loops.yaml", "--yes"}, 1, "", loop},
		{"machinefile.update", "machinefile.bad-extends", []string{"machinefile", "update", "--on", "dev", "split.yaml", "--yes"}, 2, "", split},
		{"machinefile.update", "machinefile.root-refused", []string{"machinefile", "update", "--on", "dev", "refused.yaml", "--seen", digest("dev", "refused.yaml", append(rooted("refuse"), contract.Step{Key: "greeting", Does: "move hello on dev", Run: "say hello"})...), "--yes"}, 2, "",
			"machinefile.root-refused: dev: system.root-refused: the owner"},
		{"machinefile.update", "machinefile.root-kept", []string{"machinefile", "update", "--on", "dev", "kept.yaml", "--seen", digest("dev", "kept.yaml", rooted("keep")...), "--yes"}, 1, "",
			"machinefile.root-kept: dev: system.root-kept: /usr/bin/sudo"},
	}
	lab := extensiontest.NewMachine("lab", part).On(system)
	fen := extensiontest.NewMachine("fen", part).On(system)
	old := extensiontest.NewMachine("old", part).On(system).Releasing("com.example.released.")
	if err := extension.Remember(context.Background(), lab, contract.Follows, contract.Followed{File: "Machinefile"}); err != nil {
		t.Fatal(err)
	}
	proven := map[string]bool{}
	for _, o := range outcomes {
		on := map[string]*extensiontest.Machine{"dev": dev, "lab": lab, "fen": fen, "old": old}[o.args[3]]
		exit, answered, refused := on.Command(o.args...)
		tail := o.outcome == "machinefile.bad-file" && strings.HasPrefix(refused, badFile)
		if exit != o.exit || answered != o.answered || refused != o.refused && !tail {
			t.Errorf("%s, %s:\n exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q", o.call, o.outcome, exit, o.exit, answered, o.answered, refused, o.refused)
		}
		proven[o.call+" "+o.outcome] = true
	}
	if !slices.Equal(dev.Ran, []string{"say hello", "say shout", "say hello", "say hello", "say shout"}) {
		t.Errorf("a plan or a diff ran a command, an apply or an update ran more than its steps, or one refused or not read ran any: %q", dev.Ran)
	}
	if len(fen.Ran) > 0 {
		t.Errorf("following or unfollowing a file ran %q", fen.Ran)
	}
	asked := [][]string{
		{"admin: install git as root (apt-get install git)", "admin: hold git as root (apt-mark hold git)"},
		{"admin: install refuse as root (apt-get install refuse)", "admin: hold refuse as root (apt-mark hold refuse)"},
		{"admin: install keep as root (apt-get install keep)", "admin: hold keep as root (apt-mark hold keep)"},
		{"admin: install refuse as root (apt-get install refuse)", "admin: hold refuse as root (apt-mark hold refuse)"},
		{"admin: install keep as root (apt-get install keep)", "admin: hold keep as root (apt-mark hold keep)"},
	}
	if !slices.EqualFunc(root.asked, asked, slices.Equal) {
		t.Errorf("the rights were asked for %q, want once per apply or update with admin steps, naming them all: %q", root.asked, asked)
	}
	if want := []string{"apt-get install git", "apt-mark hold git", "apt-get install keep", "apt-mark hold keep", "apt-get install keep", "apt-mark hold keep"}; !slices.Equal(root.ran, want) || root.ended != 3 {
		t.Errorf("ran as root %q and ended %d times, want %q and 3", root.ran, root.ended, want)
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

// invariant: an apply runs the plan it showed or nothing. With no digest it shows the plan and its digest and runs
// nothing; the file changes before the yes, so the yes given with the digest shown is refused and runs nothing; given
// the digest of the plan shown again, it runs that plan and answers that digest.
func TestAnApplyRunsThePlanItShowedOrNothing(t *testing.T) {
	project := systemfake.NewFiles()
	project.Lay("Machinefile", []byte("greeting: hello\n"), 0o644)
	dev := extensiontest.NewMachine("dev", machinefile.Compose(project, []extension.Key{greeting}, nil)).On(systems.Ubuntu().With(say()))
	shown := digest("dev", "Machinefile", contract.Step{Key: "greeting", Does: "say hello to dev", Run: "say hello"})
	exit, _, refused := dev.Command("machinefile", "apply", "--on", "dev", "Machinefile", "--yes")
	if want := "machinefile.unseen: " + shown + ", the plan of Machinefile on dev: greeting: say hello to dev (say hello)"; exit != 2 || refused != want {
		t.Fatalf("an apply with no digest: exit %d, refused %q; want 2 and %q", exit, refused, want)
	}
	project.Lay("Machinefile", []byte("greeting: there\n"), 0o644)
	exit, _, refused = dev.Command("machinefile", "apply", "--on", "dev", "Machinefile", "--seen", shown, "--yes")
	if want := "machinefile.plan-changed: " + shown; exit != 2 || refused != want {
		t.Fatalf("the yes to a plan that changed since it was shown: exit %d, refused %q; want 2 and %q", exit, refused, want)
	}
	if len(dev.Ran) > 0 {
		t.Fatalf("a plan shown or changed since ran %q", dev.Ran)
	}
	again := digest("dev", "Machinefile", contract.Step{Key: "greeting", Does: "say there to dev", Run: "say there"})
	exit, answered, _ := dev.Command("machinefile", "apply", "--on", "dev", "Machinefile", "--seen", again, "--yes")
	if want := `{"machine":"dev","file":"Machinefile","steps":[{"key":"greeting","does":"say there to dev","output":"there"}],"digest":"` + again + `"}` + "\n"; exit != 0 || answered != want || !slices.Equal(dev.Ran, []string{"say there"}) {
		t.Errorf("the yes to the plan shown again: exit %d, answered %q, ran %q; want 0, %q and the one step", exit, answered, dev.Ran, want)
	}
}

func TestTheBrickConformsToTheAPI(t *testing.T) {
	extensiontest.Conforms(t, machinefile.Compose(systemfake.NewFiles(), nil, nil))
}
