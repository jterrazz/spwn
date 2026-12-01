package specs_test

import (
	"bytes"
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"spwn.sh/app"
	"spwn.sh/core"
	"spwn.sh/core/engine/engine/specs/fake"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/command"
	mac "spwn.sh/core/machine/machine/specs/replaced"
)

var updateRecording = flag.Bool("record", false, "rewrite the recording of the engine the desktop replays")

// value: the file the desktop replays the engine of this tree from, beside the demo's documents.
const recording = "app/desktop/specs/pages/engine.json"

// value: the home of the proof as the recording writes it, so a place the engine names does not move from run to run.
const ownHome = "<home of the proof>"

// value: the beats of the clock before the desktop asks, each sampling the running machine once.
var beats = []string{"the first beat", "the second beat", "the third beat"}

// value: one call the desktop asks the engine, its input, what it is made on, the word given and the name typed, and
// value: the one line the engine writes back to it.
type asking struct {
	Call      string          `json:"call"`
	Input     json.RawMessage `json:"input"`
	Target    string          `json:"target,omitempty"`
	Confirmed bool            `json:"confirmed,omitempty"`
	Typed     string          `json:"typed,omitempty"`
	Told      json.RawMessage `json:"told"`
}

// value: what the desktop asks of the engine to draw its line and be judged by it, its tree and its pages: Activity
// value: over every machine, then over the one its scope names; the Overview over every machine, with their needs;
// value: Storage, Sign-ins and Ports of the running machine; the place of each machine and the Machinefile of the
// value: running one; each list of the Agent and OS spaces. Then each gesture of a machine's life its pages offer, made
// value: as the sheet makes it, with the code the engine refuses it with: with no word, with the yes, with the name
// value: typed right and wrong; before the swap, an act given all it asks is refused on a machine the released Spwn
// value: runs, `machine.released`, and the apply of a machine that follows no file is refused for that, before
// value: anything is planned. Then the acts of the pages of the extensions as their sheets send them: a move whose
// value: plugin's name was typed and an erase made on its row's plugin, which the engine refuses on a machine that is
// value: not This Mac; a share pressed on its port's row, asking nothing, which the engine refuses on a machine the
// value: released Spwn runs; a free confirmed by its yes; a removal made on its job's label, typed again, on its
// value: machine. The engine judges the extension API this tree speaks, and the next one, which a desktop newer than
// value: the engine would speak.
var askings = []struct {
	call, input, target string
	confirmed           bool
	typed, refused      string
}{
	{call: "engine.judge", input: fmt.Sprintf(`{"api":"%d"}`, extension.API)},
	{call: "engine.judge", input: fmt.Sprintf(`{"api":"%d"}`, extension.API+1)},
	{call: "engine.status", input: `{}`},
	{call: "navigation.read", input: `{}`},
	{call: "pages.list", input: `{}`},
	{call: "pages.read", input: `{"page":"machine/activity"}`},
	{call: "pages.read", input: `{"page":"machine/activity","scope":"dev"}`},
	{call: "pages.read", input: `{"page":"machine/overview"}`},
	{call: "pages.read", input: `{"page":"machine/dev/storage"}`},
	{call: "pages.read", input: `{"page":"machine/dev/sign-ins"}`},
	{call: "pages.read", input: `{"page":"machine/dev/ports"}`},
	{call: "pages.read", input: `{"page":"machine/dev"}`},
	{call: "pages.read", input: `{"page":"machine/lab"}`},
	{call: "pages.read", input: `{"page":"machine/dev/machinefile"}`},
	{call: "pages.read", input: `{"page":"agent/agents"}`},
	{call: "pages.read", input: `{"page":"agent/teams"}`},
	{call: "pages.read", input: `{"page":"agent/sandboxes"}`},
	{call: "pages.read", input: `{"page":"os/projects"}`},
	{call: "pages.read", input: `{"page":"os/workflows"}`},
	{call: "machines.start", input: `{}`, target: "lab", refused: "machine.released"},
	{call: "machines.stop", input: `{}`, target: "dev", refused: "confirmation.needed"},
	{call: "machines.stop", input: `{}`, target: "dev", confirmed: true, refused: "machine.released"},
	{call: "machines.delete", input: `{}`, target: "lab", confirmed: true, refused: "confirmation.name-needed"},
	{call: "machines.delete", input: `{}`, target: "lab", typed: "dev", refused: "confirmation.mismatch"},
	{call: "machines.delete", input: `{}`, target: "lab", typed: "lab", refused: "machine.released"},
	{call: "machinefile.apply", input: `{"seen":"6f5fd6b874e3a3ad"}`, target: "dev", confirmed: true, refused: "machinefile.follows-none"},
	{call: "storage.move", input: `{"machine":"dev","plugin":"npm"}`, typed: "npm", refused: "storage.no-home"},
	{call: "storage.erase", input: `{"machine":"dev"}`, target: "npm", typed: "npm", refused: "storage.no-home"},
	{call: "ports.share", input: `{"machine":"dev","port":"22"}`, refused: "ports.released"},
	{call: "storage.free", input: `{}`, target: "dev", confirmed: true},
	{call: "automations.remove", input: `{"machine":"dev"}`, target: "com.example.sync", typed: "com.example.sync", refused: "automations.no-job-manager"},
}

// value: the project the engine of the recording runs in, by the path of each of its files: the project `site`, two
// agents of one team, the team, a sandbox on This Mac that holds both agents, and a workflow on a clock.
var recordedFiles = map[string]string{
	"spwn.yaml":              "name: site\nharness: claude-code\n",
	"workflows/nightly.yaml": "kind: workflow\nagent: neo\nmachine: dev\non: {clock: '0 6 * * *'}\ntask: write the report\n",
	"agents/neo.yaml":        "kind: agent\nsummary: Keeps the pages of the site.\nteam: core\nharness: claude-code\n",
	"agents/trinity.yaml":    "kind: agent\nsummary: Reads what neo writes.\nteam: core\nharness: codex\n",
	"teams/core.yaml":        "kind: team\ntitle: Core\nsummary: The two who keep the site.\n",
	"sandboxes/lab.yaml":     "kind: sandbox\nagents:\n  - neo\n  - trinity\n",
}

func seededProject(t *testing.T) string {
	t.Helper()
	folder := t.TempDir()
	for name, holds := range recordedFiles {
		if err := os.MkdirAll(filepath.Join(folder, filepath.Dir(name)), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(filepath.Join(folder, name), []byte(holds), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	return folder
}

// value: one connection as the engine serves it: the line asked, and every line written back.
type connection struct {
	asked *strings.Reader
	told  bytes.Buffer
}

func (c *connection) Read(b []byte) (int, error)  { return c.asked.Read(b) }
func (c *connection) Write(b []byte) (int, error) { return c.told.Write(b) }

// invariant: the recording the desktop replays the engine of this tree from is what the program answers on its wire:
// every extension listed, over the released Spwn's two machines on a computer that is no Mac, whatever system the
// proof runs on, the running one sampled three times; each call is
// asked on a connection of its own, as the desktop asks it, and its line is the last the engine wrote. A hand edit of
// the file, or a change of what the program answers that the file does not follow, is red; `-record` rewrites it.
func TestTheRecordingTheDesktopReplaysIsWhatTheEngineAnswers(t *testing.T) {
	file, err := filepath.Abs(root + "/" + recording)
	if err != nil {
		t.Fatal(err)
	}
	home := t.TempDir()
	released := mac.Programs(t, home, map[string]string{"dev": "running", "lab": "stopped"}, inside)
	source := fake.Configuration{Variables: map[string]string{"PATH": released + ":/usr/bin:/bin", "HOME": home, "SPWN_ACTIVITY_EVERY": "0"}}
	composed, err := core.Over(source, &fake.Clock{At: time.Unix(0, 0), Step: time.Minute}, core.World{Project: seededProject(t), Computer: core.NoMac, ProvedSSH: true}, app.Extensions...)
	if err != nil {
		t.Fatal(err)
	}
	calls := slices.Concat(composed.Calls, core.Agents(composed, nil, composed.Project))
	memory := t.TempDir()
	t.Chdir(memory)
	folder, err := os.Open(memory)
	if err != nil {
		t.Fatal(err)
	}
	defer folder.Close()
	closed, err := composed.Remember(context.Background(), int(folder.Fd()))
	if err != nil {
		t.Fatal(err)
	}
	defer closed()
	program := command.Program{Name: "spwn", Calls: calls}
	for _, beat := range beats {
		if exit, _, refused := program.Told(context.Background(), []string{"engine", "beat", "dev"}); exit != 0 {
			t.Fatalf("%s: exit %d\n%s", beat, exit, refused)
		}
	}
	made := []asking{}
	var refused []string
	for _, asked := range askings {
		said := asking{Call: asked.call, Input: json.RawMessage(asked.input), Target: asked.target, Confirmed: asked.confirmed, Typed: asked.typed}
		line, err := json.Marshal(said)
		if err != nil {
			t.Fatal(err)
		}
		conn := &connection{asked: strings.NewReader(string(line) + "\n")}
		if err := command.Serve(context.Background(), conn, calls); err != nil {
			t.Fatalf("%s %s: %v", asked.call, asked.input, err)
		}
		lines := strings.Split(strings.ReplaceAll(strings.TrimSpace(conn.told.String()), home, ownHome), "\n")
		said.Told = json.RawMessage(lines[len(lines)-1])
		made = append(made, said)
		refused = append(refused, asked.refused)
	}
	for i, said := range made {
		var told struct {
			Failure struct {
				Code string `json:"code"`
			} `json:"failure"`
		}
		if err := json.Unmarshal(said.Told, &told); err != nil {
			t.Fatal(err)
		}
		if told.Failure.Code != refused[i] {
			t.Errorf("%s on %q is refused with %q, not %q: %s", said.Call, said.Target, told.Failure.Code, refused[i], said.Told)
		}
	}
	written, err := json.MarshalIndent(made, "", "    ")
	if err != nil {
		t.Fatal(err)
	}
	if *updateRecording {
		if err := os.WriteFile(file, append(written, '\n'), 0o644); err != nil {
			t.Fatal(err)
		}
		return
	}
	kept, err := os.ReadFile(file)
	if err != nil {
		t.Fatal(err)
	}
	var held, answered bytes.Buffer
	if err := json.Compact(&held, kept); err != nil {
		t.Fatal(err)
	}
	if err := json.Compact(&answered, written); err != nil {
		t.Fatal(err)
	}
	if held.String() != answered.String() {
		t.Errorf("the engine answers\n%s\nthe recording holds\n%s", answered.String(), held.String())
	}
}
