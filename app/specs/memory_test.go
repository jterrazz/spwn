package specs_test

import (
	"io"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// invariant: the memory is the engine's own, and a reset reaches nothing else. In a home seeded with the released
// tree, `memory dump` with Spwn closed says that Spwn is not open and adds no path; the engine opened makes its memory
// at 0600 in its own folder alone; `memory dump` answers, `memory.reset` empties what the program fills again, and once the
// engine is closed every seeded path is the same bytes with the same time of change, and every new path lies in the
// folder of the engine's state.
func TestTheMemoryIsTheEnginesAlone(t *testing.T) {
	binary := build(t, root)
	home := t.TempDir()
	seeded(t, home)
	adds := defaults(home)
	state := filepath.Join(home, ".local/state/spwn-next")
	p := place{home: home, state: state, socket: filepath.Join(state, "engine.sock"), lock: filepath.Join(state, "engine.lock")}
	before := inventory(t, home)

	exit, stdout, stderr := told(t, binary, t.TempDir(), home, nil, []string{"memory", "dump"}, adds...)
	if exit != 3 || stdout != "" || stderr != "Spwn is not open. Open it: spwn-next open\n" {
		t.Fatalf("memory dump with Spwn closed:\n exit %d, want 3\n stdout %q\n stderr %q", exit, stdout, stderr)
	}
	unchanged(t, before, inventory(t, home))

	closed := held(t, func(stdin io.Reader) (int, string) {
		exit, _, stderr := told(t, binary, t.TempDir(), home, stdin, engine, adds...)
		return exit, stderr
	})
	if !soon(10*time.Second, p.answers) {
		exit, stderr := closed()
		t.Fatalf("the engine never answered beside the released tree: exit %d\n%s", exit, stderr)
	}
	memory, err := os.Lstat(filepath.Join(state, "memory.db"))
	if err != nil || !memory.Mode().IsRegular() || memory.Mode().Perm() != 0o600 {
		t.Fatalf("the memory is not a file of the engine's own at 0600: %v, %v", memory, err)
	}
	for _, asked := range [][]string{{"memory", "dump"}, {"memory", "reset", "--yes"}, {"memory", "dump"}} {
		if exit, stdout, stderr := told(t, binary, t.TempDir(), home, nil, asked, adds...); exit != 0 {
			t.Fatalf("spwn-next %s: exit %d\n%s%s", strings.Join(asked, " "), exit, stdout, stderr)
		}
	}
	if exit, stderr := ended(t, p.pid(t), closed); exit != 0 {
		t.Fatalf("the engine did not end at the end of its stdin: exit %d\n%s", exit, stderr)
	}

	after := inventory(t, home)
	for name, was := range before {
		if now, kept := after[name]; !kept || !same(was, now) {
			t.Errorf("%s: removed or changed beside the memory", name)
		}
	}
	for name := range after {
		if _, seeded := before[name]; !seeded && name != ".local/state/spwn-next" && !strings.HasPrefix(name, ".local/state/spwn-next/") {
			t.Errorf("%s: written outside the folder of the engine's state", name)
		}
	}
}
