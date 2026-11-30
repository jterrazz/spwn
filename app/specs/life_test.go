package specs_test

import (
	"crypto/sha256"
	"encoding/hex"
	"io"
	"os"
	"os/exec"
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
// engine keeps answering; quit asked to stop the machines is refused, since the released Spwn runs them, and Spwn
// stays open; with the word alone, the engine stops none and ends cleanly, its socket removed and its lock free, the
// released Spwn asked nothing but its list, the machine still running, and the command line says Spwn is not open.
// The log the engine wrote is read with Spwn closed, its opening and its quit in it. A `tart` first on the PATH
// writes down every run of it, and none is written: no program of this tree runs a hypervisor before the swap.
func TestQuitLeavesTheMachinesUp(t *testing.T) {
	binary := build(t, root)
	p := placed(t)
	released, asked := mac.Witnessed(t, map[string]string{"dev": "running", "lab": "stopped"}, 0)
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
	if runs, err := os.ReadFile(hypervisor); err == nil {
		t.Errorf("the program ran a `tart`, of its PATH or its own, and no program of this tree runs a hypervisor before the swap:\n%s", runs)
	}
}

// value: the sentence a machine of the released Spwn is refused with, before the swap.
func released1(machine string) string {
	return "this machine is still run by the released Spwn: " + machine + "\n  repair: do it from the released Spwn, which runs the machines of this Mac\n"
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

// value: a `tart` of the proof, a program of this system: it keeps each machine as a folder under its TART_HOME, which
// holds a configuration, and a mark while the machine runs, and answers the words the engine's own `tart` is asked.
const fakeTart = `package main

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"
)

func main() {
	home, args := os.Getenv("TART_HOME"), os.Args[1:]
	if home == "" || len(args) == 0 {
		os.Exit(9)
	}
	at := func(name string) string { return filepath.Join(home, name) }
	there := func(name string) bool { _, err := os.Stat(at(name)); return err == nil }
	running := func(name string) bool { _, err := os.Stat(filepath.Join(at(name), "running")); return err == nil }
	refuse := func(said string) { fmt.Fprintln(os.Stderr, said); os.Exit(1) }
	switch args[0] {
	case "list":
		entries, _ := os.ReadDir(home)
		var listed []string
		for _, entry := range entries {
			listed = append(listed, fmt.Sprintf("{\"Name\":%q,\"Source\":\"local\",\"Running\":%v,\"Disk\":50}", entry.Name(), running(entry.Name())))
		}
		fmt.Printf("[%s]\n", strings.Join(listed, ","))
	case "clone":
		from, to := args[1], args[2]
		if !there(from) {
			refuse(fmt.Sprintf("VM %q does not exist", from))
		}
		if there(to) {
			refuse(fmt.Sprintf("VM %q already exists", to))
		}
		config, _ := os.ReadFile(filepath.Join(at(from), "config.json"))
		_ = os.MkdirAll(at(to), 0o700)
		_ = os.WriteFile(filepath.Join(at(to), "config.json"), config, 0o600)
	case "run":
		name := args[len(args)-1]
		if !there(name) {
			refuse(fmt.Sprintf("VM %q does not exist", name))
		}
		mark := filepath.Join(at(name), "running")
		_ = os.WriteFile(mark, nil, 0o600)
		for running(name) {
			time.Sleep(20 * time.Millisecond)
		}
	case "stop":
		_ = os.Remove(filepath.Join(at(args[len(args)-1]), "running"))
	case "delete":
		if running(args[1]) {
			refuse(fmt.Sprintf("VM %q is running", args[1]))
		}
		_ = os.RemoveAll(at(args[1]))
	case "exec":
		name := args[1]
		switch {
		case !there(name):
			refuse(fmt.Sprintf("VM %q does not exist", name))
		case !running(name):
			refuse(fmt.Sprintf("VM %q is not running", name))
		}
		if said := strings.Join(args[2:], " "); strings.Contains(said, "poweroff") || strings.Contains(said, "shutdown") {
			_ = os.Remove(filepath.Join(at(name), "running"))
		}
	case "set":
	case "ip":
		fmt.Println("192.0.2.1")
	default:
		os.Exit(9)
	}
}
`

// value: the program of fakeTart, built as the program under proof is: a program of this system, which the engine's
// own copy must be, since a script is never run.
func builtTart(t *testing.T) []byte {
	t.Helper()
	source := t.TempDir()
	if err := os.WriteFile(filepath.Join(source, "main.go"), []byte(fakeTart), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(source, "go.mod"), []byte("module faketart\n\ngo 1.22\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	program := filepath.Join(t.TempDir(), "tart")
	command := exec.Command("go", "build", "-o", program, ".")
	command.Dir, command.Env = source, append(os.Environ(), "GOWORK=off", "GOFLAGS=")
	if out, err := command.CombinedOutput(); err != nil {
		t.Fatalf("the tart of the proof does not build: %v\n%s", err, out)
	}
	raw, err := os.ReadFile(program)
	if err != nil {
		t.Fatal(err)
	}
	return raw
}

// value: the tree of the released Spwn in a home: its folder of machines, one machine with its configuration and its
// disk, and its `tart` that forces that folder. Every path under it is read to the byte.
func releasedTree(t *testing.T, home string) []string {
	t.Helper()
	files := map[string]string{
		".local/share/station/vms/legacy/config.json": `{"os":"darwin"}`,
		".local/share/station/vms/legacy/disk.img":    "disk of a machine the released Spwn runs",
		".local/bin/tart":                             "#!/bin/sh\nexec /released/tart \"$@\"\n",
	}
	var names []string
	for name, content := range files {
		at := filepath.Join(home, name)
		if err := os.MkdirAll(filepath.Dir(at), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(at, []byte(content), 0o755); err != nil {
			t.Fatal(err)
		}
		names = append(names, name)
	}
	return names
}

// invariant: a machine's whole life, made, started, listed, stopped by its own shutdown and deleted, runs on the
// engine's own `tart` in the engine's own folder of machines, with a record of Spwn's making, and leaves the tree of
// the released Spwn in the home byte for byte as it was: its machines, their disks and its `tart` unchanged.
func TestAMachinesWholeLifeLeavesTheReleasedTreeAsItWas(t *testing.T) {
	binary := build(t, root)
	p := placed(t)
	program := builtTart(t)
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
	seeded := releasedTree(t, p.home)
	before := inventory(t, p.home)
	adds := []string{"SPWN_MACHINES_HYPERVISOR=tart"}
	closed := held(t, func(stdin io.Reader) (int, string) {
		exit, _, stderr := told(t, binary, t.TempDir(), p.home, stdin, engine, adds...)
		return exit, stderr
	})
	p.opened(t)
	pid := p.pid(t)
	for _, s := range []struct {
		does string
		args []string
		in   string
	}{
		{"a machine is made from an image of this Mac", []string{"machines", "create", "dev", "--image", "base"}, "dev"},
		{"it is started", []string{"machines", "start", "dev"}, "dev"},
		{"it is listed running", []string{"machines", "list"}, "running"},
		{"it is stopped", []string{"machines", "stop", "dev", "--yes"}, "dev"},
		{"it is listed stopped", []string{"machines", "list"}, "stopped"},
		{"it is deleted by its name", []string{"machines", "delete", "dev", "--confirm", "dev"}, ""},
	} {
		exit, stdout, stderr := told(t, binary, t.TempDir(), p.home, nil, s.args, adds...)
		if exit != 0 || !strings.Contains(stdout, s.in) {
			t.Fatalf("%s:\n exit %d, want 0\n stdout %q, want it to hold %q\n stderr %q", s.does, exit, stdout, s.in, stderr)
		}
	}
	if exit, stdout, _ := told(t, binary, t.TempDir(), p.home, nil, []string{"machines", "list"}, adds...); exit != 0 || strings.Contains(stdout, "dev") {
		t.Fatalf("machines list after the delete: exit %d, stdout %q; want 0 and no dev", exit, stdout)
	}
	if exit, stderr := ended(t, pid, closed); exit != 0 {
		t.Fatalf("the engine did not end cleanly: exit %d\n%s", exit, stderr)
	}
	after := inventory(t, p.home)
	for _, name := range seeded {
		if was, now := before[name], after[name]; !same(was, now) {
			t.Errorf("%s of the released Spwn changed during the life of a machine", name)
		}
	}
	for name := range after {
		if strings.HasPrefix(name, ".local/share/station/") || name == ".local/bin" {
			if _, seen := before[name]; !seen {
				t.Errorf("%s: written in the tree of the released Spwn", name)
			}
		}
	}
}
