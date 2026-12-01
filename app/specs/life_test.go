package specs_test

import (
	"crypto/sha256"
	"encoding/hex"
	"io"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"

	"spwn.sh/app/specs/replaced"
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
// engine keeps answering; quit asked to stop the machines is refused, since the released Spwn runs them, and Spwn
// stays open; with the word alone, the engine stops none and ends cleanly, its socket removed and its lock free, the
// released Spwn asked nothing but its list, the machine still running, and the command line says Spwn is not open.
// The log the engine wrote is read with Spwn closed, its opening and its quit in it. A `tart` first on the PATH
// writes down every run of it, and none is written: no program of this tree runs a hypervisor before the swap.
func TestQuitLeavesTheMachinesUp(t *testing.T) {
	binary := build(t, root)
	p := placed(t)
	released, asked := mac.Witnessed(t, p.home, map[string]string{"dev": "running", "lab": "stopped"}, 0)
	hypervisor := filepath.Join(t.TempDir(), "tart-runs")
	recording := []byte("#!/bin/sh\necho \"$*\" >> '" + hypervisor + "'\n")
	if err := os.WriteFile(filepath.Join(released, "tart"), recording, 0o755); err != nil {
		t.Fatal(err)
	}
	own := filepath.Join(p.home, ".local", "share", "spwn-next", "tart", "tart.app", "Contents", "MacOS")
	if err := os.MkdirAll(own, 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(own, "tart"), recording, 0o700); err != nil {
		t.Fatal(err)
	}
	adds := []string{"PATH=" + released + ":" + os.Getenv("PATH")}
	closed := held(t, func(stdin io.Reader) (int, string) {
		exit, _, stderr := told(t, binary, t.TempDir(), p.home, stdin, engine, adds...)
		return exit, stderr
	})
	p.opened(t)
	pid := p.pid(t)
	if exit, _, stderr := told(t, binary, t.TempDir(), p.home, nil, []string{"status"}, adds...); exit != 0 {
		t.Fatalf("status: exit %d, want 0\n%s", exit, stderr)
	}
	for _, s := range []step{
		{"quit without the word is refused", []string{"quit"}, 2, "",
			"the call destroys what is named above, and nothing confirmed it: Spwn closes, and what it shares from this Mac ends with it, while its machines keep running\n  repair: read what is lost, then run it again with --yes\n"},
		{"the engine still answers", []string{"machines", "list"}, 0, "dev\trunning\nlab\tstopped\n", ""},
		{"a machine of the released Spwn is not started here", []string{"machines", "start", "lab"}, 2, "", released1("lab")},
		{"nor stopped", []string{"machines", "stop", "dev", "--yes"}, 2, "", released1("dev")},
		{"nor deleted", []string{"machines", "delete", "dev", "--confirm", "dev"}, 2, "", released1("dev")},
		{"a machine the released Spwn runs is never stopped here, and the quit is refused", []string{"quit", "--stop-machines", "--yes"}, 2, "",
			"this machine is still run by the released Spwn, so it was not stopped and Spwn stays open: dev\n  repair: stop it from the released Spwn, which runs it, or quit without --stop-machines\n"},
		{"the engine still answers after the refused stop", []string{"machines", "list"}, 0, "dev\trunning\nlab\tstopped\n", ""},
		{"quit with the word stops no machine", []string{"quit", "--yes"}, 0, `{"data":{"stopped":[]},"citation":null,"machine":null}` + "\n", ""},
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
	if runs, err := os.ReadFile(hypervisor); err == nil {
		t.Errorf("the program ran a `tart`, of its PATH or its own, and no program of this tree runs a hypervisor before the swap:\n%s", runs)
	}
}

// value: the sentence a machine of the released Spwn is refused with, before the swap.
func released1(machine string) string {
	return "this machine is still run by the released Spwn: " + machine + "\n  repair: do it from the released Spwn, which runs the machines of this Mac\n"
}

// invariant: restart loses no call it took. Once the list the engine took at its opening is no longer fresh, a fleet
// whose list takes a while is shown, restart is asked while it is
// listed, and the show answers whole; restart answers once it has, with the pid of the engine, which is the same
// process, answering again on its socket under the same lock, and which still ends cleanly at the end of its stdin.
func TestRestartLosesNoCallItTook(t *testing.T) {
	binary := build(t, root)
	p := placed(t)
	takes := 1500 * time.Millisecond
	released, asked := mac.Witnessed(t, p.home, map[string]string{"dev": "running"}, takes)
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
	probe := filepath.Join(released, "now")
	if !soon(10*time.Second, func() bool {
		opening, err := os.Stat(asked)
		if err != nil || os.WriteFile(probe, nil, 0o600) != nil {
			return false
		}
		now, err := os.Stat(probe)
		return err == nil && now.ModTime().Sub(opening.ModTime()) > takes+mac.Fresh
	}) {
		t.Fatal("the list the engine took at its opening never went stale")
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
	if want := `{"data":{"pid":` + strconv.Itoa(pid) + `},"citation":null,"machine":null}` + "\n"; exit != 0 || stdout != want || stderr != "" {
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
		`{"check":"open","says":"Spwn is not open, so the program that runs its machines, its permissions, its needs and the link to each paired Mac are not checked","repair":"open Spwn, then run doctor again"}]},"citation":null,"machine":null}` + "\n"
	if exit != 0 || stdout != want || stderr != "" {
		t.Fatalf("doctor beside a leftover socket:\n exit %d, want 0\n stdout %q\n   want %q\n stderr %q", exit, stdout, want, stderr)
	}
	unchanged(t, before, inventory(t, p.home))
}

// invariant: a machine's whole life, made, started, listed, stopped by its own shutdown and deleted, runs on the
// engine's own `tart` in the engine's own folder of machines, with a record of Spwn's making, and leaves the tree of
// the released Spwn in the home byte for byte as it was: its machines, their disks and its `tart` unchanged.
func TestAMachinesWholeLifeLeavesTheReleasedTreeAsItWas(t *testing.T) {
	binary := build(t, root)
	p := placed(t)
	program, err := os.ReadFile(build(t, root, "./app/specs/replaced/tart"))
	if err != nil {
		t.Fatal(err)
	}
	place := filepath.Join(p.data, "tart", "tart.app", "Contents", "MacOS")
	if err := os.MkdirAll(place, 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(place, "tart"), program, 0o700); err != nil {
		t.Fatal(err)
	}
	summed := sha256.Sum256(program)
	if err := os.WriteFile(filepath.Join(p.data, "tart", "tart.sum"), []byte(hex.EncodeToString(summed[:])), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(filepath.Join(p.machines, "base"), 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(p.machines, "base", "config.json"), []byte(`{"os":"linux"}`), 0o600); err != nil {
		t.Fatal(err)
	}
	marked(t, p.home)
	seeded := replaced.Tree(t, p.home)
	before := inventory(t, p.home)
	adds := []string{"SPWN_MACHINES_HYPERVISOR=tart"}
	closed := held(t, func(stdin io.Reader) (int, string) {
		exit, _, stderr := told(t, binary, t.TempDir(), p.home, stdin, engine, adds...)
		return exit, stderr
	})
	p.opened(t)
	pid := p.pid(t)
	for _, s := range []step{
		{"a machine is made from an image of this Mac", []string{"machines", "create", "dev", "--image", "base"}, 0, `{"data":{"name":"dev","state":"stopped","disk":50},"citation":null,"machine":null}` + "\n", ""},
		{"it is started", []string{"machines", "start", "dev"}, 0, "name\tdev\nstate\trunning\n", ""},
		{"it is listed running", []string{"machines", "list"}, 0, "dev\trunning\n", ""},
		{"it is stopped", []string{"machines", "stop", "dev", "--yes"}, 0, `{"data":{"name":"dev","state":"stopped"},"citation":null,"machine":null}` + "\n", ""},
		{"it is listed stopped", []string{"machines", "list"}, 0, "dev\tstopped\n", ""},
		{"it is deleted by its name", []string{"machines", "delete", "dev", "--confirm", "dev"}, 0, `{"data":{"name":"dev"},"citation":null,"machine":null}` + "\n", ""},
		{"the fleet holds no machine of the engine's making", []string{"machines", "list"}, 0, "", ""},
	} {
		exit, stdout, stderr := told(t, binary, t.TempDir(), p.home, nil, s.args, adds...)
		if exit != s.exit || stdout != s.stdout || stderr != s.stderr {
			t.Errorf("%s:\n exit %d, want %d\n stdout %q\n   want %q\n stderr %q\n   want %q", s.does, exit, s.exit, stdout, s.stdout, stderr, s.stderr)
		}
	}
	if exit, stderr := ended(t, pid, closed); exit != 0 {
		t.Fatalf("the engine did not end cleanly: exit %d\n%s", exit, stderr)
	}
	after := inventory(t, p.home)
	for _, name := range seeded {
		if !same(before[name], after[name]) {
			t.Errorf("%s of the released Spwn changed during the life of a machine", name)
		}
	}
	for name := range after {
		if _, seen := before[name]; !seen && replaced.Of(name) {
			t.Errorf("%s: written in the tree of the released Spwn", name)
		}
	}
}

// value: the marker the owner makes in the one account whose engine may run machines of its own, laid in a home of the
// proofs.
func marked(t *testing.T, home string) {
	t.Helper()
	folder := filepath.Join(home, ".config", "spwn-next")
	if err := os.MkdirAll(folder, 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(folder, "own-machines"), nil, 0o600); err != nil {
		t.Fatal(err)
	}
}

// invariant: an engine configured for its own `tart` refuses to start in a home that holds no marker, and in a marked
// home while the released Spwn's engine answers: each draws its sentence, what it names and its repair, exits with the
// status of a refusal, and nothing of the hypervisor
// is placed, no machine folder made and nothing written in the owner's ssh files.
func TestTheEnginesOwnHypervisorIsRefusedWithoutTheMarkerOrBesideTheReleasedEngine(t *testing.T) {
	binary := build(t, root)
	adds := []string{"SPWN_MACHINES_HYPERVISOR=tart"}
	unmarked := placed(t)
	answered := placed(t)
	marked(t, answered.home)
	listening(t, replaced.Socket(answered.home))
	for _, c := range []struct {
		does   string
		at     place
		exit   int
		stderr string
	}{
		{"no marker", unmarked, 2, "the engine runs machines of its own, on its own tart, only in an account whose owner made the file ~/.config/spwn-next/own-machines, and this home holds none, so nothing of the hypervisor was composed: ~/.config/spwn-next/own-machines: a folder on the way to the file is not there, and a write makes no folder: .config/spwn-next/own-machines\n" +
			"  repair: make the file ~/.config/spwn-next/own-machines in the account meant for the engine's own machines, never the one the released Spwn runs in, or set machines.hypervisor back to released\n"},
		{"the released engine answers", answered, 2, "the released Spwn's engine answers on this Mac, and the engine never makes, starts or adopts a machine of its own while it does: " + replaced.Socket(answered.home) + "\n" +
			"  repair: quit the released Spwn and stop its engine first, or do it from the released Spwn\n"},
	} {
		exit, stdout, stderr := told(t, binary, t.TempDir(), c.at.home, nil, engine, adds...)
		if exit != c.exit || stdout != "" || stderr != c.stderr {
			t.Errorf("%s:\n exit %d, want %d\n stdout %q\n stderr %q\n   want %q", c.does, exit, c.exit, stdout, stderr, c.stderr)
		}
		for _, left := range []string{filepath.Join(c.at.data, "tart"), c.at.machines, filepath.Join(c.at.home, ".ssh")} {
			if _, err := os.Lstat(left); err == nil {
				t.Errorf("%s: %s was made by an engine refused its hypervisor", c.does, left)
			}
		}
	}
}
