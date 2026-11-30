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

// value: one call the desktop asks the engine, its input, and the one line the engine writes back to it.
type asking struct {
	Call  string          `json:"call"`
	Input json.RawMessage `json:"input"`
	Told  json.RawMessage `json:"told"`
}

// value: what the desktop asks of the engine to draw its line and be judged by it, its tree and its pages: Activity
// value: over every machine, then over the one its scope names; the Overview over every machine, with their needs;
// value: Storage and Sign-ins of the running machine; then each list of the Agent and OS spaces. The engine judges the
// value: extension API this tree speaks, and the next one, which a desktop newer than the engine would speak.
var askings = []struct{ call, input string }{
	{"engine.judge", fmt.Sprintf(`{"api":"%d"}`, extension.API)},
	{"engine.judge", fmt.Sprintf(`{"api":"%d"}`, extension.API+1)},
	{"engine.status", `{}`},
	{"navigation.read", `{}`},
	{"pages.list", `{}`},
	{"pages.read", `{"page":"machine/activity"}`},
	{"pages.read", `{"page":"machine/activity","scope":"dev"}`},
	{"pages.read", `{"page":"machine/overview"}`},
	{"pages.read", `{"page":"machine/dev/storage"}`},
	{"pages.read", `{"page":"machine/dev/sign-ins"}`},
	{"pages.read", `{"page":"agent/agents"}`},
	{"pages.read", `{"page":"agent/teams"}`},
	{"pages.read", `{"page":"agent/sandboxes"}`},
	{"pages.read", `{"page":"os/projects"}`},
	{"pages.read", `{"page":"os/workflows"}`},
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
	composed, err := core.Over(source, &fake.Clock{At: time.Unix(0, 0), Step: time.Minute}, core.World{Project: seededProject(t), Computer: core.NoMac}, app.Extensions...)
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
	for _, asked := range askings {
		line, err := json.Marshal(map[string]json.RawMessage{"call": json.RawMessage(`"` + asked.call + `"`), "input": json.RawMessage(asked.input)})
		if err != nil {
			t.Fatal(err)
		}
		conn := &connection{asked: strings.NewReader(string(line) + "\n")}
		if err := command.Serve(context.Background(), conn, calls); err != nil {
			t.Fatalf("%s %s: %v", asked.call, asked.input, err)
		}
		lines := strings.Split(strings.ReplaceAll(strings.TrimSpace(conn.told.String()), home, ownHome), "\n")
		made = append(made, asking{Call: asked.call, Input: json.RawMessage(asked.input), Told: json.RawMessage(lines[len(lines)-1])})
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
