package local_test

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
	"testing"
	"time"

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

// value: whether a process is still there; a zombie of a reaped group is not.
func alive(pid int) bool {
	return syscall.Kill(pid, 0) == nil
}

func gone(t *testing.T, pid int) {
	t.Helper()
	for range 50 {
		if !alive(pid) {
			return
		}
		time.Sleep(20 * time.Millisecond)
	}
	t.Errorf("process %d is still alive", pid)
}

// invariant: a command ends with everything it started, however it ends: on its own, at the end of its context, and
// past its bound though a child it left holds its pipes.
func TestACommandEndsWithEverythingItStarted(t *testing.T) {
	place := t.TempDir()
	child := filepath.Join(place, "child")
	install(t, filepath.Join(place, "lingers"), "#!/bin/sh\n( while :; do :; done ) &\necho $! > '"+child+"'\nprintf started\n")
	install(t, filepath.Join(place, "waits"), "#!/bin/sh\n( while :; do :; done ) &\necho $! > '"+child+"'\nwhile :; do :; done\n")
	install(t, filepath.Join(place, "holds"), "#!/bin/sh\n( while :; do printf 'held held held '; done ) &\necho $! > '"+child+"'\nexit 0\n")
	pid := func(t *testing.T) int {
		t.Helper()
		for range 100 {
			if data, err := os.ReadFile(child); err == nil && strings.TrimSpace(string(data)) != "" {
				n, err := strconv.Atoi(strings.TrimSpace(string(data)))
				if err != nil {
					t.Fatal(err)
				}
				return n
			}
			time.Sleep(10 * time.Millisecond)
		}
		t.Fatal("the program wrote no child")
		return 0
	}
	runner := local.Runner{}

	t.Run("a command that ends on its own takes what it left running with it", func(t *testing.T) {
		_ = os.Remove(child)
		ran, err := runner.Run(context.Background(), contract.Command{Program: filepath.Join(place, "lingers")})
		if err != nil || ran.Output != "started" {
			t.Fatalf("got %+v, %v", ran, err)
		}
		gone(t, pid(t))
	})
	t.Run("an unattended command ends with what it started at the end of its context", func(t *testing.T) {
		_ = os.Remove(child)
		ctx, cancel := context.WithTimeout(context.Background(), 300*time.Millisecond)
		defer cancel()
		started := time.Now()
		_, err := runner.Run(ctx, contract.Command{Program: filepath.Join(place, "waits")})
		var known *failure.Error
		if !errors.As(err, &known) || known.Mode.Code != contract.Interrupted.Code {
			t.Errorf("got %v", err)
		}
		if time.Since(started) > 3*time.Second {
			t.Errorf("it took %s to end", time.Since(started))
		}
		gone(t, pid(t))
	})
	t.Run("a read past its bound ends with what it started though a child holds the pipes", func(t *testing.T) {
		_ = os.Remove(child)
		started := time.Now()
		_, err := runner.Run(context.Background(), contract.Command{Program: filepath.Join(place, "holds"), Most: 4096})
		var known *failure.Error
		if !errors.As(err, &known) || known.Mode.Code != contract.TooLoud.Code {
			t.Errorf("got %v", err)
		}
		if time.Since(started) > 3*time.Second {
			t.Errorf("it took %s to end", time.Since(started))
		}
		gone(t, pid(t))
	})
}
