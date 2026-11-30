package local_test

import (
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
	"testing"

	"golang.org/x/sys/unix"

	"spwn.sh/core/engine/system/contract"
	"spwn.sh/core/engine/system/internal/infrastructure/local"
	"spwn.sh/core/engine/system/specs/contracttest"
	"spwn.sh/core/engine/system/specs/fake"
	"spwn.sh/core/kernel/failure"
)

// value: a program of the suite as a stand-in of the shell, written for the run: it says what it is told with the
// shell's own words, and runs nothing of the computer but the shell.
func script(program fake.Program) string {
	var lines []string
	lines = append(lines, "#!/bin/sh")
	if program.Says != "" {
		lines = append(lines, fmt.Sprintf("printf '%%s' '%s'", program.Says))
	}
	if program.Fails != "" {
		lines = append(lines, fmt.Sprintf("printf '%%s' '%s' >&2", program.Fails))
	}
	if program.Echoes != "" {
		lines = append(lines, fmt.Sprintf(`printf '%%s' "${%s-unset}"`, program.Echoes))
	}
	if program.Reads {
		lines = append(lines, `while IFS= read -r line || [ -n "$line" ]; do printf '%s' "$line"; done`)
	}
	if program.Floods {
		lines = append(lines, "while :; do printf 'spwn spwn spwn spwn '; done")
	}
	if program.Interrupted {
		lines = append(lines, "kill -INT $$")
	}
	lines = append(lines, "exit "+strconv.Itoa(program.Exits))
	return strings.Join(lines, "\n") + "\n"
}

func install(t *testing.T, at string, body string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(at), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(at, []byte(body), 0o755); err != nil {
		t.Fatal(err)
	}
}

func TestTheDoorRunsAProgramAsTheContractSays(t *testing.T) {
	contracttest.Runner(t, func(t *testing.T, installed contracttest.Installed) (contract.Runner, string) {
		place := t.TempDir()
		for at, program := range installed {
			install(t, filepath.Join(place, at), script(program))
		}
		return local.Runner{}, place
	})
}

func TestTheDoorHoldsFilesAsTheContractSays(t *testing.T) {
	contracttest.Files(t, func(t *testing.T) (contract.Files, contracttest.Ground) {
		root := t.TempDir()
		files, err := local.Open(root)
		if err != nil {
			t.Fatal(err)
		}
		return files, contracttest.Disk(root)
	})
}

func TestTheDoorHoldsWhatOnlyARealFolderHolds(t *testing.T) {
	contracttest.Hazards(t, func(t *testing.T, root string) contract.Files {
		files, err := local.Open(root)
		if err != nil {
			t.Fatal(err)
		}
		return files
	})
}

// invariant: a private folder is made at mode 0700 with each folder on its way that was not there, and one there
// already keeps the mode it had; Make still makes 0755.
func TestTheDoorMakesAPrivateFolderForTheOwnerAlone(t *testing.T) {
	root := t.TempDir()
	files, err := local.Open(root)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.Mkdir(filepath.Join(root, "kept"), 0o755); err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	for _, c := range []struct {
		name string
		make func(context.Context, string) error
		want os.FileMode
	}{{"kept/own", files.Private, 0o700}, {"a/b/own", files.Private, 0o700}, {"plain", files.Make, 0o755}, {"kept", files.Private, 0o755}} {
		if err := c.make(ctx, c.name); err != nil {
			t.Fatalf("%s: %v", c.name, err)
		}
		if info, err := os.Stat(filepath.Join(root, c.name)); err != nil || info.Mode().Perm() != c.want {
			t.Errorf("%s: %v, %v, want %v", c.name, info, err, c.want)
		}
	}
	if info, err := os.Stat(filepath.Join(root, "a")); err != nil || info.Mode().Perm() != 0o700 {
		t.Errorf("a way folder: %v, %v", info, err)
	}
}

func TestTheDoorErasesAndMovesAFolderAsOnlyARealFolderHoldsIt(t *testing.T) {
	contracttest.TreeHazards(t, func(t *testing.T, root string) contract.Files {
		files, err := local.Open(root)
		if err != nil {
			t.Fatal(err)
		}
		return files
	})
}

// value: a child a program starts, and the four pipes the test reads it by: `life` is held open by the child alone, so
// reading it to its end is waiting for everything the child started to be gone; `ready` and `armed` order the
// program, the child and the test, and `go` lets the child begin only once the test is armed.
type lineage struct {
	life, ready, armed, release string
	settled                     chan struct{}
	reader                      *os.File
}

// value: the pipes of one run, and the test armed on them: when the program says the child holds `life`, the test lets
// go of its own end of it and calls `then`. `life` is opened without blocking, so its open needs no writer yet, then
// read blocking: Go polls no fifo on darwin, where a read without blocking answers EAGAIN while a writer lives.
func arm(t *testing.T, place string, then func()) *lineage {
	t.Helper()
	l := &lineage{life: filepath.Join(place, "life"), ready: filepath.Join(place, "ready"), armed: filepath.Join(place, "armed"), release: filepath.Join(place, "go"), settled: make(chan struct{})}
	for _, pipe := range []string{l.life, l.ready, l.armed, l.release} {
		if err := syscall.Mkfifo(pipe, 0o600); err != nil {
			t.Fatal(err)
		}
	}
	reader, err := os.OpenFile(l.life, os.O_RDONLY|syscall.O_NONBLOCK, 0)
	if err != nil {
		t.Fatal(err)
	}
	holder, err := os.OpenFile(l.life, os.O_WRONLY, 0)
	if err != nil {
		t.Fatal(err)
	}
	if err := syscall.SetNonblock(int(reader.Fd()), false); err != nil {
		t.Fatal(err)
	}
	l.reader = reader
	go func() {
		defer close(l.settled)
		told, err := os.Open(l.armed)
		if err != nil {
			return
		}
		_, _ = io.Copy(io.Discard, told)
		_ = told.Close()
		_ = holder.Close()
		then()
	}()
	return l
}

// value: the shell lines of a program that starts a child holding `life`, waits for its word, tells the test it is
// armed, and lets the child go on with `then`.
func (l *lineage) program(child, parent string) string {
	return "#!/bin/sh\n( exec 3> '" + l.life + "'; echo > '" + l.ready + "'; read _ < '" + l.release + "'; " + child + " ) &\nread _ < '" + l.ready + "'\necho > '" + l.armed + "'\necho > '" + l.release + "'\n" + parent
}

// invariant: waiting for what a command started is reading `life` to its end, which comes when the last process
// holding it is gone, so nothing here waits on the clock.
func (l *lineage) gone(t *testing.T) {
	t.Helper()
	<-l.settled
	if _, err := io.Copy(io.Discard, l.reader); err != nil {
		t.Fatal(err)
	}
	_ = l.reader.Close()
}

// invariant: a command runs in a session of its own, with no terminal to ask through: it cannot open the engine's
// `/dev/tty` to read a password or an answer, whatever terminal the engine was started from.
func TestACommandHasNoTerminalToAskThrough(t *testing.T) {
	place := t.TempDir()
	told, release := filepath.Join(place, "told"), filepath.Join(place, "go")
	for _, pipe := range []string{told, release} {
		if err := syscall.Mkfifo(pipe, 0o600); err != nil {
			t.Fatal(err)
		}
	}
	install(t, filepath.Join(place, "asks"), "#!/bin/sh\nif (exec 3</dev/tty) 2>/dev/null; then printf 'a terminal'; fi\nprintf '%s' \"$$\" > '"+told+"'\nread _ < '"+release+"'\n")
	session := make(chan string, 1)
	go func() {
		said, err := os.ReadFile(told)
		if err != nil {
			session <- err.Error()
			return
		}
		pid, err := strconv.Atoi(string(said))
		if err != nil {
			session <- err.Error()
		} else if sid, err := unix.Getsid(pid); err != nil {
			session <- err.Error()
		} else if sid != pid {
			session <- fmt.Sprintf("the session of %d is %d", pid, sid)
		} else {
			session <- ""
		}
		_ = os.WriteFile(release, []byte("\n"), 0o600)
	}()
	ran, err := local.Runner{}.Run(context.Background(), contract.Command{Program: filepath.Join(place, "asks")})
	if err != nil || ran.Exit != 0 || ran.Output != "" {
		t.Errorf("got %+v, %v", ran, err)
	}
	if own := <-session; own != "" {
		t.Errorf("not a session of its own: %s", own)
	}
}

// invariant: a command ends with everything it started, however it ends: on its own, at the end of its context, and
// past its bound though a child it left holds its pipes.
func TestACommandEndsWithEverythingItStarted(t *testing.T) {
	runner := local.Runner{}

	t.Run("a command that ends on its own takes what it left running with it", func(t *testing.T) {
		place := t.TempDir()
		l := arm(t, place, func() {})
		install(t, filepath.Join(place, "lingers"), l.program("while :; do :; done", "printf started\n"))
		ran, err := runner.Run(context.Background(), contract.Command{Program: filepath.Join(place, "lingers")})
		if err != nil || ran.Output != "started" {
			t.Fatalf("got %+v, %v", ran, err)
		}
		l.gone(t)
	})
	t.Run("an unattended command ends with what it started at the end of its context", func(t *testing.T) {
		place := t.TempDir()
		ctx, cancel := context.WithCancel(context.Background())
		defer cancel()
		l := arm(t, place, cancel)
		install(t, filepath.Join(place, "waits"), l.program("while :; do :; done", "while :; do :; done\n"))
		_, err := runner.Run(ctx, contract.Command{Program: filepath.Join(place, "waits")})
		var known *failure.Error
		if !errors.As(err, &known) || known.Mode.Code != contract.Interrupted.Code {
			t.Errorf("got %v", err)
		}
		l.gone(t)
	})
	t.Run("a read past its bound ends with what it started though a child holds the pipes", func(t *testing.T) {
		place := t.TempDir()
		l := arm(t, place, func() {})
		install(t, filepath.Join(place, "holds"), l.program("while :; do printf 'held held held '; done", "exit 0\n"))
		_, err := runner.Run(context.Background(), contract.Command{Program: filepath.Join(place, "holds"), Most: 4096})
		var known *failure.Error
		if !errors.As(err, &known) || known.Mode.Code != contract.TooLoud.Code {
			t.Errorf("got %v", err)
		}
		l.gone(t)
	})
}
