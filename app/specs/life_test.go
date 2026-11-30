package specs_test

import (
	"io"
	"os"
	"path/filepath"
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

// value: the script the released Spwn installs at `~/.local/bin/tart`, which forces its own folder of machines on
// every run; this one marks that it ran, then answers as that folder, whose one machine `dev` runs.
func releasedShim(ran, folder string) string {
	return "#!/bin/sh\n: > '" + ran + "'\nTART_HOME='" + folder + "'\nexport TART_HOME\necho '[{\"Name\":\"dev\",\"Source\":\"local\",\"Running\":true}]'\n"
}

// value: a file laid at place, with its mode set whatever the umask of the computer.
func laidAt(t *testing.T, place string, data []byte, mode os.FileMode) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(place), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(place, data, mode); err != nil {
		t.Fatal(err)
	}
	if err := os.Chmod(place, mode); err != nil {
		t.Fatal(err)
	}
}

// invariant: quit --stop-machines runs no `tart` but the one installed where Homebrew installs it, by its absolute
// path, and only a program of this system that only its owner can change. The released Spwn's script at
// `~/.local/bin/tart`, first on the PATH the engine is opened with, is never run, and the folder of machines it forces
// is left byte for byte, whatever stands at the Homebrew place: nothing, a script, or a program its group can write.
// Each refuses the quit in its own words, and Spwn stays open until a plain quit closes it. The TART_HOME the engine
// inherited, and the folder `tart` takes when it is not told, `~/.tart`, are never touched, and the machine the
// released Spwn runs is never asked to stop.
func TestQuitNeverRunsTheTartOnItsPath(t *testing.T) {
	folder, err := filepath.EvalSymlinks(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	homebrew := filepath.Join(folder, "homebrew", "bin", "tart")
	binary := build(t, root, homebrew)
	itself, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	program, err := os.ReadFile(itself)
	if err != nil {
		t.Fatal(err)
	}
	unread := "the machines could not be listed, so none was stopped and Spwn stays open: machines: "
	untrusted := "the tart installed where Homebrew installs it is not a program of this system that only its owner can change, so it is never run: "
	for _, c := range []struct {
		name string
		lay  func()
		says func(at, file string) string
	}{
		{"nothing at the Homebrew place", func() {}, func(at, _ string) string {
			return "no tart is installed where Homebrew installs it, so no machine of its own is run or listed: " + at
		}},
		{"a script at the Homebrew place", func() { laidAt(t, homebrew, []byte(releasedShim(homebrew+".ran", homebrew+".vms")), 0o755) }, func(at, file string) string {
			return untrusted + at + ": " + file + " is a script"
		}},
		{"a program its group can write", func() { laidAt(t, homebrew, program, 0o775) }, func(at, file string) string {
			return untrusted + at + ": " + file + " can be changed by others than its owner"
		}},
	} {
		t.Run(c.name, func(t *testing.T) {
			_ = os.Remove(homebrew)
			c.lay()
			p := placed(t)
			released, asked := mac.Witnessed(t, map[string]string{"dev": "running"}, 0)
			shims := filepath.Join(p.home, ".local", "bin")
			ran, shimFolder := filepath.Join(t.TempDir(), "shim-ran"), filepath.Join(p.home, "released", "vms")
			laidAt(t, filepath.Join(shims, "tart"), []byte(releasedShim(ran, shimFolder)), 0o755)
			inherited := t.TempDir()
			for _, laid := range []string{filepath.Join(inherited, "vms", "dev", "config.json"), filepath.Join(p.home, ".tart", "vms", "dev", "config.json"), filepath.Join(shimFolder, "dev", "config.json"), filepath.Join(shimFolder, "dev", "disk.img")} {
				laidAt(t, laid, []byte("{}\n"), 0o600)
			}
			before, tartBefore, shimBefore := inventory(t, inherited), inventory(t, filepath.Join(p.home, ".tart")), inventory(t, shimFolder)
			adds := []string{"PATH=" + shims + ":" + released + ":" + os.Getenv("PATH"), "TART_HOME=" + inherited}
			closed := held(t, func(stdin io.Reader) (int, string) {
				exit, _, stderr := told(t, binary, t.TempDir(), p.home, stdin, engine, adds...)
				return exit, stderr
			})
			p.opened(t)
			pid := p.pid(t)
			exit, stdout, stderr := told(t, binary, t.TempDir(), p.home, nil, []string{"quit", "--stop-machines", "--yes"}, adds...)
			want := unread + c.says(homebrew, homebrew) + "\n  repair: run doctor, which says whether the program that runs the machines answers, then quit again\n"
			if exit != 1 || stdout != "" || stderr != want {
				t.Fatalf("quit --stop-machines:\n exit %d, want 1\n stdout %q\n stderr %q\n   want %q", exit, stdout, stderr, want)
			}
			if exit, stdout, _ := told(t, binary, t.TempDir(), p.home, nil, []string{"quit", "--yes"}, adds...); exit != 0 || stdout != `{"data":{"stopped":[]},"citation":null}`+"\n" {
				t.Fatalf("quit after the refused stop: exit %d, stdout %q; want Spwn open and closed by it", exit, stdout)
			}
			if !p.gone(pid, 2*time.Second) {
				t.Fatal("the engine outlived its quit by two seconds, or left its socket or its lock behind")
			}
			if exit, stderr := closed(); exit != 0 {
				t.Fatalf("the engine did not end cleanly at its quit: exit %d\n%s", exit, stderr)
			}
			for _, mark := range []string{ran, homebrew + ".ran"} {
				if _, err := os.Stat(mark); err == nil {
					t.Errorf("a script was run as tart: %s", mark)
				}
			}
			unchanged(t, shimBefore, inventory(t, shimFolder))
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
		})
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
