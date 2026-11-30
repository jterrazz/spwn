package beside_test

import (
	"bytes"
	"crypto/sha256"
	"errors"
	"io"
	"io/fs"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"syscall"
	"testing"
	"time"
)

const root = "../../.."

// value: the program, built once for the story.
var binary string

func TestMain(m *testing.M) {
	dir, err := os.MkdirTemp("", "beside-proof-")
	if err != nil {
		panic(err)
	}
	binary = filepath.Join(dir, "spwn-next")
	build := exec.Command("go", "build", "-o", binary, "./app/cli")
	build.Dir, build.Env = root, append(os.Environ(), "GOWORK=off")
	if out, err := build.CombinedOutput(); err != nil {
		panic("the program does not build: " + err.Error() + "\n" + string(out))
	}
	code := m.Run()
	_ = os.RemoveAll(dir)
	os.Exit(code)
}

// value: the released Spwn's tree in a home, rows 1 to 10 of ENGINE-BESIDE's table: its state, its stores, its
// keys, its logs, its machines, its settings, the owner's files it writes, and its binary.
var released = map[string]string{
	".local/state/station/agent.sock":                    "",
	".local/state/station/device-key.pub":                "ssh-ed25519 AAAA released\n",
	".local/state/station/device-key.enclave":            "enclave\n",
	".local/state/station/device-key-unattended.enclave": "enclave\n",
	".local/state/station/vault.json":                    "{}\n",
	".local/state/station/leases.json":                   "{}\n",
	".local/state/station/ledger.json":                   "{}\n",
	".local/state/station/journal.jsonl":                 "{}\n",
	".local/state/station/devices.json":                  "{}\n",
	".local/state/station/engine.json":                   "{}\n",
	".local/state/station/engine.lock":                   "41\n",
	".local/state/station/runs.lock":                     "",
	".local/state/station/runs/dev.pid":                  "42\n",
	".local/state/station/known_hosts/dev":               "dev ssh-ed25519 AAAA\n",
	".local/state/station/logs/engine.log":               "started\n",
	".local/share/station/vms/dev/config.json":           "{}\n",
	".config/station/preferences.json":                   "{}\n",
	".config/station/services.env":                       "",
	".cache/station/release.json":                        "{}\n",
	".ssh/config":                                        "Host dev\n    IdentityAgent ~/.local/state/station/agent.sock\n",
	".zshrc":                                             "# >>> spwn >>>\n# <<< spwn <<<\n",
	".agents/skills/spwn/SKILL.md":                       "# spwn\n",
	".claude/skills/spwn/SKILL.md":                       "# spwn\n",
	".local/bin/station":                                 "#!/bin/sh\n",
	".tart/vms/dev/config.json":                          "{}\n",
}

// value: the four folders the engine of this tree may write in a home that sets no root of its own.
var own = []string{".config/spwn-next", ".local/share/spwn-next", ".local/state/spwn-next", ".cache/spwn-next"}

// value: what a file is, read to the byte: its kind and mode, its time of change, and its content.
type entry struct {
	mode    fs.FileMode
	changed time.Time
	sum     [sha256.Size]byte
}

func listed(t *testing.T, home string) map[string]entry {
	t.Helper()
	all := map[string]entry{}
	err := filepath.WalkDir(home, func(place string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		info, err := d.Info()
		if err != nil {
			return err
		}
		name, _ := filepath.Rel(home, place)
		e := entry{mode: info.Mode()}
		if !d.IsDir() {
			e.changed = info.ModTime()
		}
		if info.Mode().IsRegular() {
			raw, err := os.ReadFile(place)
			if err != nil {
				return err
			}
			e.sum = sha256.Sum256(raw)
		}
		all[name] = e
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	return all
}

// value: the released engine's socket, answering for the whole story.
func answering(t *testing.T, socket string) {
	t.Helper()
	listener, err := net.Listen("unix", socket)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = listener.Close() })
	go func() {
		for {
			conn, err := listener.Accept()
			if err != nil {
				return
			}
			_ = conn.Close()
		}
	}()
}

func answers(socket string) bool {
	conn, err := net.DialTimeout("unix", socket, 200*time.Millisecond)
	if err != nil {
		return false
	}
	_ = conn.Close()
	return true
}

// value: an engine started as Spwn Next starts it, holding its stdin.
type engine struct {
	command *exec.Cmd
	stdin   io.WriteCloser
	stderr  *bytes.Buffer
}

func opened(t *testing.T, env []string, socket string) engine {
	t.Helper()
	command := exec.Command(binary, "internal", "engine")
	command.Dir, command.Env = t.TempDir(), env
	var stderr bytes.Buffer
	command.Stderr = &stderr
	stdin, err := command.StdinPipe()
	if err != nil {
		t.Fatal(err)
	}
	if err := command.Start(); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_ = stdin.Close()
		_ = command.Process.Kill()
		_ = command.Wait()
	})
	for deadline := time.Now().Add(10 * time.Second); !answers(socket); time.Sleep(20 * time.Millisecond) {
		if time.Now().After(deadline) {
			t.Fatalf("the engine never answered on %s:\n%s", socket, &stderr)
		}
	}
	return engine{command: command, stdin: stdin, stderr: &stderr}
}

func looked(t *testing.T, env []string, words ...string) {
	t.Helper()
	command := exec.Command(binary, words...)
	command.Dir, command.Env = t.TempDir(), env
	if out, err := command.CombinedOutput(); err != nil {
		t.Fatalf("spwn-next %s: %v\n%s", strings.Join(words, " "), err, out)
	}
}

// invariant: the engine of this tree, open beside the released Spwn's whole tree, writes in its own four folders and
// nowhere else. A home seeded with the released tree, its socket answering, sees the engine opened, asked, killed
// with no word, opened again over the socket it left, asked, and closed by the end of its stdin; then every seeded
// file is the same bytes with the same time of change, the released socket is the same file and still answers, and
// every new path lies under one of the four `spwn-next` folders.
func TestTheEngineWritesNothingOutsideItsFolder(t *testing.T) {
	home := t.TempDir()
	for name, content := range released {
		place := filepath.Join(home, name)
		if err := os.MkdirAll(filepath.Dir(place), 0o700); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(place, []byte(content), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	theirs := filepath.Join(home, ".local/state/station/engine.sock")
	answering(t, theirs)
	before := listed(t, home)
	socketBefore, err := os.Stat(theirs)
	if err != nil {
		t.Fatal(err)
	}

	env := []string{"HOME=" + home, "PATH=" + os.Getenv("PATH")}
	socket := filepath.Join(home, ".local/state/spwn-next/engine.sock")
	first := opened(t, env, socket)
	looked(t, env, "status")
	if err := first.command.Process.Signal(syscall.SIGKILL); err != nil {
		t.Fatal(err)
	}
	_ = first.command.Wait()
	second := opened(t, env, socket)
	looked(t, env, "status")
	if err := second.stdin.Close(); err != nil {
		t.Fatal(err)
	}
	if err := second.command.Wait(); err != nil {
		t.Fatalf("the engine did not end at the end of its stdin: %v\n%s", err, second.stderr)
	}

	after := listed(t, home)
	for name, was := range before {
		now, kept := after[name]
		switch {
		case !kept:
			t.Errorf("%s: the engine removed it", name)
		case now.mode != was.mode || now.sum != was.sum || !now.changed.Equal(was.changed):
			t.Errorf("%s: the engine changed it", name)
		}
	}
	for name := range after {
		_, seeded := before[name]
		if !seeded && !slices.ContainsFunc(own, func(folder string) bool { return name == folder || strings.HasPrefix(name, folder+"/") }) {
			t.Errorf("%s: written outside the engine's own folders", name)
		}
	}
	socketAfter, err := os.Stat(theirs)
	if err != nil || !os.SameFile(socketBefore, socketAfter) || !answers(theirs) {
		t.Errorf("the released socket was replaced or no longer answers: %v", err)
	}
	if _, err := os.Stat(socket); !errors.Is(err, os.ErrNotExist) {
		t.Errorf("the engine left its socket behind: %v", err)
	}
}
