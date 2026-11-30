package specs_test

import (
	"io"
	"path/filepath"
	"strings"
	"testing"
)

// invariant: `use` works with Spwn closed, as COMMANDS.md says: the command line keeps the choice in the memory it
// holds as the engine would, and the engine opened after it reads the same choice, since one memory keeps it.
func TestUseKeepsTheChoiceWithSpwnClosed(t *testing.T) {
	binary := build(t, root)
	home := homed(t)
	adds := append(defaults(home), "SPWN_CLI_TERMINAL=t1")
	chosen := `{"data":{"terminal":"t1","machine":"This Mac","before":"This Mac","since":"`
	for _, c := range []struct {
		args   []string
		answer string
	}{
		{[]string{"use", "--json"}, `{"data":{"terminal":"t1","machine":"","before":"","since":""}`},
		{[]string{"use", "This Mac", "--json"}, chosen},
		{[]string{"use", "--json"}, chosen},
	} {
		exit, stdout, stderr := told(t, binary, t.TempDir(), home, nil, c.args, adds...)
		if exit != 0 || !strings.HasPrefix(stdout, c.answer) {
			t.Errorf("closed, spwn-next %v: exit %d\n%s%s", c.args, exit, stdout, stderr)
		}
	}

	p := place{home: home, socket: filepath.Join(home, ".local/state/spwn-next/engine.sock"), lock: filepath.Join(home, ".local/state/spwn-next/engine.lock")}
	closed := held(t, func(stdin io.Reader) (int, string) {
		exit, _, stderr := told(t, binary, t.TempDir(), home, stdin, engine, adds...)
		return exit, stderr
	})
	p.opened(t)
	if exit, stdout, stderr := told(t, binary, t.TempDir(), home, nil, []string{"use", "--json"}, adds...); exit != 0 || !strings.HasPrefix(stdout, chosen) {
		t.Errorf("open, spwn-next use: exit %d\n%s%s", exit, stdout, stderr)
	}
	if exit, stderr := ended(t, p.pid(t), closed); exit != 0 {
		t.Fatalf("the engine did not end at the end of its stdin: exit %d\n%s", exit, stderr)
	}
}
