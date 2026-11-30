package specs_test

import (
	"bytes"
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"path/filepath"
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

// value: one call the desktop asks the engine, its input, the thing an act was made on and the word given with it, as
// the line carries them, and the one line the engine writes back to it.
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
// value: Storage, Sign-ins and Ports of the running machine. The engine judges the extension API this tree speaks, and
// value: the next one, which a desktop newer than the engine would speak. Then the acts of those pages as their sheets
// value: send them: a move whose plugin's name was typed, which the engine refuses on a machine that is not This Mac;
// value: a share whose port was typed; a free confirmed by its yes.
var askings = []struct {
	call, input, target, typed string
	confirmed                  bool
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
	{call: "storage.move", input: `{"machine":"dev","plugin":"npm"}`, typed: "npm"},
	{call: "ports.share", input: `{"machine":"dev","port":"3000"}`, typed: "3000"},
	{call: "storage.free", input: `{}`, target: "dev", confirmed: true},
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
	composed, err := core.Over(source, &fake.Clock{At: time.Unix(0, 0), Step: time.Minute}, core.World{Project: t.TempDir(), Computer: core.NoMac}, app.Extensions...)
	if err != nil {
		t.Fatal(err)
	}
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
	program := command.Program{Name: "spwn", Calls: composed.Calls}
	for _, beat := range beats {
		if exit, _, refused := program.Told(context.Background(), []string{"engine", "beat", "dev"}); exit != 0 {
			t.Fatalf("%s: exit %d\n%s", beat, exit, refused)
		}
	}
	made := []asking{}
	for _, asked := range askings {
		said := asking{Call: asked.call, Input: json.RawMessage(asked.input), Target: asked.target, Confirmed: asked.confirmed, Typed: asked.typed}
		line, err := json.Marshal(said)
		if err != nil {
			t.Fatal(err)
		}
		conn := &connection{asked: strings.NewReader(string(line) + "\n")}
		if err := command.Serve(context.Background(), conn, composed.Calls); err != nil {
			t.Fatalf("%s %s: %v", asked.call, asked.input, err)
		}
		lines := strings.Split(strings.ReplaceAll(strings.TrimSpace(conn.told.String()), home, ownHome), "\n")
		said.Told = json.RawMessage(lines[len(lines)-1])
		made = append(made, said)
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
