package specs_test

import (
	"io"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// invariant: `use` works with Spwn closed, as COMMANDS.md says, and takes no lock of the engine: the command line keeps
// the choice of each terminal in the folder of the program's state, one file per terminal, and the engine opened
// after it reads none of it. A command the choice redirects runs where it points, says so on the stream of refusals,
// and a machine the engine does not know refuses it as `--on` would, never answered for This Mac.
func TestUseKeepsTheChoiceWithSpwnClosed(t *testing.T) {
	binary := build(t, root)
	home := homed(t)
	adds := append(defaults(home), "SPWN_CLI_TERMINAL=t1")
	chosen := `{"data":{"terminal":"t1","machine":"build","before":"This Mac","since":"`
	for _, c := range []struct {
		args   []string
		answer string
	}{
		{[]string{"use", "--json"}, `{"data":{"terminal":"t1","machine":"This Mac","before":"","since":""},"citation":null,"machine":null}`},
		{[]string{"use", "build", "--json"}, chosen},
		{[]string{"use", "--json"}, chosen},
	} {
		exit, stdout, stderr := told(t, binary, t.TempDir(), home, nil, c.args, adds...)
		if exit != 0 || !strings.HasPrefix(stdout, c.answer) {
			t.Errorf("closed, spwn-next %v: exit %d\n%s%s", c.args, exit, stdout, stderr)
		}
	}
	state := filepath.Join(home, ".local/state/spwn-next")
	if _, err := os.Stat(filepath.Join(state, "use", "t1")); err != nil {
		t.Errorf("the choice of t1 is not kept in the folder of the state: %v", err)
	}
	if _, err := os.Stat(filepath.Join(state, "engine.lock")); !os.IsNotExist(err) {
		t.Errorf("use took the lock of the engine with Spwn closed: %v", err)
	}

	p := place{home: home, socket: filepath.Join(state, "engine.sock"), lock: filepath.Join(state, "engine.lock")}
	closed := held(t, func(stdin io.Reader) (int, string) {
		exit, _, stderr := told(t, binary, t.TempDir(), home, stdin, engine, adds...)
		return exit, stderr
	})
	p.opened(t)
	if exit, stdout, stderr := told(t, binary, t.TempDir(), home, nil, []string{"use", "--json"}, adds...); exit != 0 || !strings.HasPrefix(stdout, chosen) {
		t.Errorf("open, spwn-next use: exit %d\n%s%s", exit, stdout, stderr)
	}
	exit, stdout, stderr := told(t, binary, t.TempDir(), home, nil, []string{"plugins", "list", "--json"}, adds...)
	refused := `{"error":{"code":"extension.no-machine","type":"not-found","subject":"build","when":"this host has no machine of that name","repair":"run ` + "`machines list`" + ` to read the names"}}` + "\n"
	if exit != 2 || stdout != refused || stderr != "on build (spwn-next use)\n" {
		t.Errorf("open, spwn-next plugins list where use chose a machine the engine does not know: exit %d\n%s%s", exit, stdout, stderr)
	}
	noSandboxMachine := `{"error":{"code":"sandbox.no-machine","type":"not-found","subject":"build","when":"this host has no machine of that name","repair":"run ` + "`machines list`" + ` to read the names"}}` + "\n"
	for _, args := range [][]string{
		{"sandboxes", "list"},
		{"sandboxes", "show", "lab"},
		{"sandboxes", "create", "lab"},
		{"sandboxes", "enter", "lab"},
		{"sandboxes", "logs", "lab"},
		{"sandboxes", "edit", "lab", "--name", "research"},
		{"sandboxes", "delete", "lab", "--confirm", "lab"},
	} {
		exit, stdout, stderr := told(t, binary, t.TempDir(), home, nil, append(args, "--json"), adds...)
		if exit != 2 || stdout != noSandboxMachine || stderr != "on build (spwn-next use)\n" {
			t.Errorf("open, spwn-next %v where use chose a machine the engine does not know: exit %d\n%s%s", args, exit, stdout, stderr)
		}
	}
	if exit, stderr := ended(t, p.pid(t), closed); exit != 0 {
		t.Fatalf("the engine did not end at the end of its stdin: exit %d\n%s", exit, stderr)
	}
}
