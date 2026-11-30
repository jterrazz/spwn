package specs_test

import (
	"io"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"

	mac "spwn.sh/core/machine/machine/specs/replaced"
)

func state(t *testing.T, released, machine string) string {
	t.Helper()
	raw, err := os.ReadFile(filepath.Join(released, "machines", machine))
	if err != nil {
		t.Fatal(err)
	}
	return string(raw)
}

// invariant: quit leaves the machines up. With a machine running, quit asked without the word is refused and the
// engine keeps answering; with the word alone, the engine stops none and ends cleanly, its socket removed and its lock
// free, the released Spwn asked nothing but its list, the machine still running, and the command line says Spwn is
// not open. The log the engine wrote is read with Spwn closed, its opening and its quit in it.
func TestQuitLeavesTheMachinesUp(t *testing.T) {
	binary := build(t, root)
	p := placed(t)
	released, asked := mac.Witnessed(t, map[string]string{"dev": "running"}, 0)
	adds := []string{"PATH=" + released + ":" + os.Getenv("PATH")}
	closed := held(t, func(stdin io.Reader) (int, string) {
		exit, _, stderr := told(t, binary, t.TempDir(), p.home, stdin, engine, adds...)
		return exit, stderr
	})
	p.opened(t)
	pid := p.pid(t)
	for _, s := range []step{
		{"quit without the word is refused", []string{"quit"}, 2, "",
			"the call destroys what is named above, and nothing confirmed it: Spwn closes, and what it shares from this Mac ends with it, while its machines keep running\n  repair: read what is lost, then run it again with --yes\n"},
		{"the engine still answers", []string{"machines", "list"}, 0, "dev\trunning\n", ""},
		{"quit with the word stops no machine", []string{"quit", "--yes"}, 0, `{"data":{"stopped":[]},"citation":null}` + "\n", ""},
	} {
		exit, stdout, stderr := told(t, binary, t.TempDir(), p.home, nil, s.args, adds...)
		if exit != s.exit || stdout != s.stdout || stderr != s.stderr {
			t.Fatalf("%s:\n exit %d, want %d\n stdout %q\n   want %q\n stderr %q\n   want %q", s.does, exit, s.exit, stdout, s.stdout, stderr, s.stderr)
		}
	}
	if !p.gone(pid, 2*time.Second) {
		t.Fatal("the engine outlived its quit by two seconds, or left its socket or its lock behind")
	}
	if exit, stderr := closed(); exit != 0 {
		t.Fatalf("the engine did not end cleanly at its quit: exit %d\n%s", exit, stderr)
	}
	if now := state(t, released, "dev"); now != "running" {
		t.Fatalf("the machine is %s after quit, want running", now)
	}
	commands, err := os.ReadFile(asked)
	if err != nil {
		t.Fatal(err)
	}
	for _, line := range strings.Split(strings.TrimSpace(string(commands)), "\n") {
		if line != "machines --this-mac --json" {
			t.Errorf("the released Spwn was asked %q, and quit asks no machine to change", line)
		}
	}
	if exit, _, stderr := told(t, binary, t.TempDir(), p.home, nil, []string{"status"}, adds...); exit != 3 || stderr != "Spwn is not open. Open it: spwn-next open\n" {
		t.Fatalf("status after quit: exit %d, stderr %q, want it not open", exit, stderr)
	}
	exit, stdout, _ := told(t, binary, t.TempDir(), p.home, nil, []string{"logs"}, adds...)
	for _, says := range []string{`"from":"engine","says":"opened, pid ` + strconv.Itoa(pid) + `"`, `"says":"engine.quit refused: confirmation.needed"`, `"from":"engine","says":"quit"`} {
		if exit != 0 || !strings.Contains(stdout, says) {
			t.Errorf("logs after quit: exit %d, want 0 and a line %s\n%s", exit, says, stdout)
		}
	}
}

// value: a stand-in `tart` that writes down every run it is asked, its words in `asked` and its whole environment in
// `env`, each run's closed by a line `--`, then answers as a folder whose one machine `own` runs until it is stopped.
const witness = `#!/bin/sh
here="$(dirname "$0")"
echo "$*" >> "$here/asked"
env >> "$here/env"
echo -- >> "$here/env"
case "$1" in
list) [ -e "$here/stopped" ] && echo '[{"Name":"own","Source":"local","Running":false}]' || echo '[{"Name":"own","Source":"local","Running":true}]' ;;
stop) : > "$here/stopped" ;;
esac
`

// value: what a shell sets of its own in the environment of the script it runs, whatever it was handed.
var shellOwn = []string{"PWD", "OLDPWD", "SHLVL", "_"}

// invariant: quit --stop-machines stops the machines the engine runs itself, through the hypervisor brick alone, and
// nothing else: each run of `tart` is handed exactly two variables, PATH, the engine's own then the folders Homebrew
// and the system keep, and TART_HOME, the folder of machines in the engine's own folder of data; the TART_HOME the
// engine inherited, and the folder `tart` takes when it is not told, `~/.tart`, are never handed or touched, and the
// machine the released Spwn runs is never asked to stop.
func TestQuitStopsOnlyTheEnginesOwnMachines(t *testing.T) {
	binary := build(t, root)
	p := placed(t)
	released, asked := mac.Witnessed(t, map[string]string{"dev": "running"}, 0)
	programs := t.TempDir()
	if err := os.WriteFile(filepath.Join(programs, "tart"), []byte(witness), 0o755); err != nil {
		t.Fatal(err)
	}
	inherited := t.TempDir()
	for _, laid := range []string{filepath.Join(inherited, "vms", "dev", "config.json"), filepath.Join(p.home, ".tart", "vms", "dev", "config.json")} {
		if err := os.MkdirAll(filepath.Dir(laid), 0o700); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(laid, []byte("{}\n"), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	before, tartBefore := inventory(t, inherited), inventory(t, filepath.Join(p.home, ".tart"))
	path := programs + ":" + released + ":" + os.Getenv("PATH")
	adds := []string{"PATH=" + path, "TART_HOME=" + inherited}
	closed := held(t, func(stdin io.Reader) (int, string) {
		exit, _, stderr := told(t, binary, t.TempDir(), p.home, stdin, engine, adds...)
		return exit, stderr
	})
	p.opened(t)
	pid := p.pid(t)
	exit, stdout, stderr := told(t, binary, t.TempDir(), p.home, nil, []string{"quit", "--stop-machines", "--yes"}, adds...)
	if want := `{"data":{"stopped":["own"]},"citation":null}` + "\n"; exit != 0 || stdout != want || stderr != "" {
		t.Fatalf("quit --stop-machines:\n exit %d, want 0\n stdout %q\n   want %q\n stderr %q", exit, stdout, want, stderr)
	}
	if !p.gone(pid, 2*time.Second) {
		t.Fatal("the engine outlived its quit by two seconds, or left its socket or its lock behind")
	}
	if exit, stderr := closed(); exit != 0 {
		t.Fatalf("the engine did not end cleanly at its quit: exit %d\n%s", exit, stderr)
	}
	runs, err := os.ReadFile(filepath.Join(programs, "asked"))
	if err != nil {
		t.Fatal(err)
	}
	if !slices.Contains(strings.Split(strings.TrimSpace(string(runs)), "\n"), "stop --timeout 30 own") {
		t.Errorf("tart was asked %q; want the engine's own machine stopped", runs)
	}
	handed, err := os.ReadFile(filepath.Join(programs, "env"))
	if err != nil {
		t.Fatal(err)
	}
	want := []string{"PATH=" + path + ":/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin", "TART_HOME=" + p.machines}
	for _, run := range strings.Split(strings.TrimSuffix(string(handed), "--\n"), "--\n") {
		seen := slices.DeleteFunc(strings.Split(strings.TrimSpace(run), "\n"), func(pair string) bool {
			name, _, _ := strings.Cut(pair, "=")
			return slices.Contains(shellOwn, name)
		})
		slices.Sort(seen)
		if !slices.Equal(seen, want) {
			t.Errorf("a run of tart was handed %q; want exactly %q", seen, want)
		}
	}
	unchanged(t, before, inventory(t, inherited))
	unchanged(t, tartBefore, inventory(t, filepath.Join(p.home, ".tart")))
	if now := state(t, released, "dev"); now != "running" {
		t.Fatalf("the released Spwn's machine is %s after quit, want running", now)
	}
	if commands, err := os.ReadFile(asked); err == nil {
		for _, line := range strings.Split(strings.TrimSpace(string(commands)), "\n") {
			if line != "machines --this-mac --json" {
				t.Errorf("the released Spwn was asked %q, and a quit asks none of its machines to change", line)
			}
		}
	}
}

// invariant: restart loses no call it took. A fleet whose list takes a while is shown, restart is asked while it is
// listed, and the show answers whole; restart answers once it has, with the pid of the engine, which is the same
// process, answering again on its socket under the same lock, and which still ends cleanly at the end of its stdin.
func TestRestartLosesNoCallItTook(t *testing.T) {
	binary := build(t, root)
	p := placed(t)
	released, _ := mac.Witnessed(t, map[string]string{"dev": "running"}, 1500*time.Millisecond)
	adds := []string{"PATH=" + released + ":" + os.Getenv("PATH")}
	closed := held(t, func(stdin io.Reader) (int, string) {
		exit, _, stderr := told(t, binary, t.TempDir(), p.home, stdin, engine, adds...)
		return exit, stderr
	})
	p.opened(t)
	pid := p.pid(t)
	type said struct {
		exit           int
		stdout, stderr string
	}
	listing := filepath.Join(released, "listing")
	_ = os.Remove(listing)
	starting := make(chan said, 1)
	go func() {
		exit, stdout, stderr := told(t, binary, t.TempDir(), p.home, nil, []string{"machines", "list"}, adds...)
		starting <- said{exit, stdout, stderr}
	}()
	if !soon(10*time.Second, func() bool {
		_, err := os.Stat(listing)
		return err == nil
	}) {
		t.Fatal("the fleet was never listed")
	}
	exit, stdout, stderr := told(t, binary, t.TempDir(), p.home, nil, []string{"restart"}, adds...)
	if want := `{"data":{"pid":` + strconv.Itoa(pid) + `},"citation":null}` + "\n"; exit != 0 || stdout != want || stderr != "" {
		t.Fatalf("restart:\n exit %d, want 0\n stdout %q\n   want %q\n stderr %q", exit, stdout, want, stderr)
	}
	select {
	case started := <-starting:
		if started.exit != 0 || started.stdout != "dev\trunning\n" || started.stderr != "" {
			t.Fatalf("the list taken before the restart: exit %d\n stdout %q\n stderr %q", started.exit, started.stdout, started.stderr)
		}
	case <-time.After(10 * time.Second):
		t.Fatal("the list taken before the restart never answered")
	}
	p.opened(t)
	if again := p.pid(t); again != pid {
		t.Fatalf("the engine came back as pid %d, want the same process %d", again, pid)
	}
	if exit, _, stderr := told(t, binary, t.TempDir(), p.home, nil, []string{"machines", "list"}, adds...); exit != 0 {
		t.Fatalf("machines list after restart: exit %d\n%s", exit, stderr)
	}
	if exit, stderr := ended(t, pid, closed); exit != 0 {
		t.Fatalf("the engine restarted did not end cleanly at the end of its stdin: exit %d\n%s", exit, stderr)
	}
	if !p.gone(pid, 2*time.Second) {
		t.Fatal("the engine restarted left its socket or its lock behind")
	}
}

// invariant: logs --follow answers the lines the engine wrote, then each line it writes after, as it comes, read by
// the command line from the engine's log while the engine answers: the opening first, then a quit it refused while
// the follow ran, and the follow ends when it is interrupted by Ctrl-C, with the status 130.
func TestLogsFollowsTheLinesAsTheEngineWritesThem(t *testing.T) {
	binary := build(t, root)
	p := placed(t)
	closed := held(t, func(stdin io.Reader) (int, string) {
		exit, _, stderr := told(t, binary, t.TempDir(), p.home, stdin, engine)
		return exit, stderr
	})
	p.opened(t)
	pid := p.pid(t)
	out, interrupt := following(t, binary, t.TempDir(), p.home, []string{"logs", "--follow"})
	opened := `"from":"engine","says":"opened, pid ` + strconv.Itoa(pid) + `"`
	if !soon(10*time.Second, func() bool { return strings.Contains(out.String(), opened) }) {
		t.Fatalf("logs --follow never answered the opening of the engine:\n%s", out.String())
	}
	if exit, _, _ := told(t, binary, t.TempDir(), p.home, nil, []string{"quit"}); exit != 2 {
		t.Fatalf("quit without the word: exit %d, want 2", exit)
	}
	refused := `"says":"engine.quit refused: confirmation.needed"`
	if !soon(10*time.Second, func() bool { return strings.Contains(out.String(), refused) }) {
		t.Fatalf("logs --follow never answered the line written after it began:\n%s", out.String())
	}
	if first, _, _ := strings.Cut(out.String(), "\n"); strings.Contains(first, refused) {
		t.Fatalf("the refused quit came in the first answer, written before the follow began:\n%s", out.String())
	}
	if exit := interrupt(); exit != 130 {
		t.Fatalf("logs --follow interrupted by Ctrl-C: exit %d, want 130", exit)
	}
	if exit, stderr := ended(t, pid, closed); exit != 0 {
		t.Fatalf("the engine did not end cleanly at the end of its stdin: exit %d\n%s", exit, stderr)
	}
}

// invariant: doctor names each leftover of Spwn's own with its repair, and touches none: a socket left at the
// engine's place that answers nobody is said, after the command the PATH of the proof does not hold and before the
// checks that wait for Spwn open, and the home keeps every path as it was.
func TestDoctorNamesALeftoverSocket(t *testing.T) {
	binary := build(t, root)
	p := placed(t)
	p.folder(t, 0o700)
	abandoned(t, p.socket)
	before := inventory(t, p.home)
	exit, stdout, stderr := told(t, binary, t.TempDir(), p.home, nil, []string{"doctor"})
	want := `{"data":{"findings":[` +
		`{"check":"install","says":"no program named spwn-next is on PATH, so a terminal cannot run Spwn","repair":"put the folder of Spwn's command on PATH, then run doctor again"},` +
		`{"check":"socket","says":"a socket is left at the place of the engine, and no engine answers on it: ` + p.socket + `","repair":"open Spwn: its engine removes a socket that answers nobody before it binds its own"},` +
		`{"check":"open","says":"Spwn is not open, so the program that runs its machines, its permissions, its needs and the link to each paired Mac are not checked","repair":"open Spwn, then run doctor again"}]},"citation":null}` + "\n"
	if exit != 0 || stdout != want || stderr != "" {
		t.Fatalf("doctor beside a leftover socket:\n exit %d, want 0\n stdout %q\n   want %q\n stderr %q", exit, stdout, want, stderr)
	}
	unchanged(t, before, inventory(t, p.home))
}
