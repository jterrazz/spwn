package specs_test

import (
	"errors"
	"io"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
	"testing"
	"time"

	"spwn.sh/specs/systems/released"
)

// value: the programs of a home whose released Spwn runs one machine, dev, a Mac with no battery reached by an `ssh`
// that runs the line it is handed on the bench itself: `pmset` says the Mac draws from its adapter, and `caffeinate`
// writes its process in the home, then holds for as long as a keep-awake asks.
var farMac = map[string]string{
	released.Program: `#!/bin/sh
case "$*" in
"machines --this-mac --json") echo '{"macs":[{"name":"this","this_mac":true,"vms":[{"name":"dev","state":"running"}]}]}' ;;
*) echo "unexpected: $*" >&2; exit 64 ;;
esac
`,
	"ssh": `#!/bin/sh
while [ $# -gt 0 ] && [ "$1" != "--" ]; do shift; done
shift
exec /bin/sh -c "$*"
`,
	"pmset":      "#!/bin/sh\necho \"Now drawing from 'AC Power'\"\n",
	"caffeinate": "#!/bin/sh\necho $$ > \"$HOME/held\"\nexec sleep 600\n",
}

// value: the engine open in a home of its own with dev kept awake for four hours, its process and the process that
// holds dev; `closed` closes its stdin and answers how it ended.
func keptAwake(t *testing.T) (p place, engined, holding int, closed func() (int, string)) {
	t.Helper()
	binary := build(t, root)
	p = placed(t)
	bin := t.TempDir()
	for name, script := range farMac {
		if err := os.WriteFile(filepath.Join(bin, name), []byte(script), 0o700); err != nil {
			t.Fatal(err)
		}
	}
	path := "PATH=" + bin + ":" + os.Getenv("PATH")
	closed = held(t, func(stdin io.Reader) (int, string) {
		exit, _, stderr := told(t, binary, t.TempDir(), p.home, stdin, engine, path)
		return exit, stderr
	})
	p.opened(t)
	if exit, _, stderr := told(t, binary, t.TempDir(), p.home, nil, []string{"awake", "keep", "--on", "dev", "4h", "--json"}, path); exit != 0 {
		t.Fatalf("awake keep dev 4h: exit %d\n%s", exit, stderr)
	}
	if !soon(5*time.Second, func() bool {
		raw, _ := os.ReadFile(filepath.Join(p.home, "held"))
		number, err := strconv.Atoi(strings.TrimSpace(string(raw)))
		holding = number
		return err == nil
	}) {
		t.Fatal("the keep-awake never held dev")
	}
	t.Cleanup(func() { _ = syscall.Kill(holding, syscall.SIGKILL) })
	return p, p.pid(t), holding, closed
}

// value: whether the hold of that process is gone within two seconds.
func letGo(holding int) bool {
	return soon(2*time.Second, func() bool { return errors.Is(syscall.Kill(holding, 0), syscall.ESRCH) })
}

// invariant: the end of its stdin, Spwn Next gone, ends the keep-awake the engine holds: the Mac is let go as the
// engine shuts down, and no hold survives it.
func TestNoKeepAwakeOutlivesTheEndOfTheEnginesStdin(t *testing.T) {
	_, _, holding, closed := keptAwake(t)
	if exit, stderr := closed(); exit != 0 {
		t.Fatalf("the engine did not end cleanly at the end of its stdin: exit %d\n%s", exit, stderr)
	}
	if !letGo(holding) {
		t.Fatalf("the hold %d outlived the end of the engine's stdin by two seconds", holding)
	}
}

// invariant: SIGTERM, what Spwn Next sends at quit, ends the keep-awake the engine holds as the end of its stdin does.
func TestNoKeepAwakeOutlivesTerm(t *testing.T) {
	p, engined, holding, closed := keptAwake(t)
	if err := syscall.Kill(engined, syscall.SIGTERM); err != nil {
		t.Fatal(err)
	}
	if !p.gone(engined, 2*time.Second) {
		_ = syscall.Kill(engined, syscall.SIGKILL)
		t.Fatal("the engine outlived SIGTERM by two seconds")
	}
	if exit, stderr := closed(); exit != 0 {
		t.Fatalf("the engine did not end cleanly on SIGTERM: exit %d\n%s", exit, stderr)
	}
	if !letGo(holding) {
		t.Fatalf("the hold %d outlived SIGTERM by two seconds", holding)
	}
}
