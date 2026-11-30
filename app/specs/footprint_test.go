package specs_test

import (
	"bufio"
	"errors"
	"io"
	"net"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"spwn.sh/specs/systems/released"
)

// value: the one line the desktop asks to draw the Overview of every machine, on a connection of its own.
const overviewOfEvery = `{"call":"pages.read","input":{"page":"machine/overview"}}`

// value: the last line the engine writes back to one call asked on a connection of its own.
func asked(t *testing.T, socket, line string) string {
	t.Helper()
	conn, err := net.DialTimeout("unix", socket, time.Second)
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	if err := conn.SetDeadline(time.Now().Add(10 * time.Second)); err != nil {
		t.Fatal(err)
	}
	if _, err := io.WriteString(conn, line+"\n"); err != nil {
		t.Fatal(err)
	}
	last := ""
	lines := bufio.NewScanner(conn)
	lines.Buffer(make([]byte, 1<<20), 4<<20)
	for lines.Scan() {
		last = lines.Text()
	}
	return last
}

// invariant: the footprint of the engine on the released Spwn is one list. Opened as Spwn Next opens it, with the
// released command line first on the PATH writing down every run of it word by word, and asked the Overview of every
// machine once, then closed by the end of its stdin, the engine ran that command line exactly once, with exactly the
// words `machines --this-mac --json`, and ran none of the other programs of the released Spwn: neither `ssh`, since
// no machine runs, nor `tart`.
func TestTheEngineAsksTheReleasedSpwnOneListAndNothingElse(t *testing.T) {
	binary := build(t, root)
	p := placed(t)
	folder := t.TempDir()
	runs := filepath.Join(folder, "runs")
	writes := `{ printf '%s' "$(basename "$0")"; for word in "$@"; do printf ' [%s]' "$word"; done; printf '\n'; } >> '` + runs + "'\n"
	programs := map[string]string{
		released.Program: "#!/bin/sh\n" + writes + `printf '{"macs":[{"name":"this","this_mac":true,"vms":[{"name":"lab","state":"stopped"}]}]}\n'` + "\n",
		"ssh":            "#!/bin/sh\n" + writes + "exit 255\n",
		"tart":           "#!/bin/sh\n" + writes + "exit 1\n",
	}
	for name, script := range programs {
		if err := os.WriteFile(filepath.Join(folder, name), []byte(script), 0o755); err != nil {
			t.Fatal(err)
		}
	}
	adds := append(defaults(p.home), "PATH="+folder+":"+os.Getenv("PATH"))
	closed := held(t, func(stdin io.Reader) (int, string) {
		exit, _, stderr := told(t, binary, t.TempDir(), p.home, stdin, engine, adds...)
		return exit, stderr
	})
	p.opened(t)
	if told := asked(t, p.socket, overviewOfEvery); !strings.Contains(told, `lab`) {
		t.Errorf("the Overview of every machine does not show the machine the released Spwn lists:\n%s", told)
	}
	if exit, stderr := ended(t, p.pid(t), closed); exit != 0 {
		t.Fatalf("the engine did not end at the end of its stdin: exit %d\n%s", exit, stderr)
	}
	ran, err := os.ReadFile(runs)
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		t.Fatal(err)
	}
	if want := released.Program + " [machines] [--this-mac] [--json]\n"; string(ran) != want {
		t.Errorf("the engine ran, of the released Spwn's programs:\n%s\nwant exactly one list:\n%s", ran, want)
	}
}
