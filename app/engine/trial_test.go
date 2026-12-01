package engine

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"syscall"
	"testing"
	"time"

	core "spwn.sh/core/engine/engine"
	"spwn.sh/core/engine/engine/contract"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
)

// value: the variable that makes this test's own program a new build on trial, by how it behaves: `silent` never
// answers, `dies` ends before its hello, `greets` answers as an engine of the folder `SPWN_TRIAL_STATE`.
const role = "SPWN_TRIAL_ROLE"

func TestMain(m *testing.M) {
	switch os.Getenv(role) {
	case "silent":
		time.Sleep(time.Hour)
		os.Exit(0)
	case "dies":
		os.Exit(7)
	case "greets":
		status := call.Bind(contract.StatusOf, func(context.Context, contract.NoInput) (contract.Status, error) {
			return contract.Status{Open: true, PID: os.Getpid()}, nil
		})
		own := func(syscall.RawConn) (int, error) { return os.Getuid(), nil }
		if err := (Process{Calls: []call.Handler{status}, State: os.Getenv("SPWN_TRIAL_STATE"), Held: os.Stdin, Peer: own}).Run(context.Background()); err != nil {
			os.Exit(1)
		}
		os.Exit(0)
	}
	os.Exit(m.Run())
}

// value: a trial that counts what it was asked: kept, or put back.
type counted struct{ kept, back atomic.Int32 }

func (c *counted) trial() core.Trial {
	return core.Trial{
		Version: "1.1.0",
		Kept:    func(context.Context) error { c.kept.Add(1); return nil },
		Back:    func(context.Context) error { c.back.Add(1); return nil },
	}
}

// value: the engine that asks for the trial, in a folder of its own, its stdin a pipe the proof closes, and the
// command of the new build: this program, in the role said.
func trialed(t *testing.T, as string) (Process, *os.File, []string) {
	t.Helper()
	state := filepath.Join(short(t), "s")
	if err := os.Mkdir(state, 0o700); err != nil {
		t.Fatal(err)
	}
	read, write, err := os.Pipe()
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = read.Close(); _ = write.Close() })
	t.Setenv(role, as)
	t.Setenv("SPWN_TRIAL_STATE", state)
	status := call.Bind(contract.StatusOf, func(context.Context, contract.NoInput) (contract.Status, error) { return contract.Status{}, nil })
	return Process{Calls: []call.Handler{status}, State: state, Held: read}, write, []string{"-test.run=^$"}
}

func log(t *testing.T, p Process) string {
	t.Helper()
	raw, _ := os.ReadFile(filepath.Join(p.State, logFolder, logFile))
	return string(raw)
}

// invariant: a new build that never answers its first hello is told to end and put back, in its time: the build
// before is back, the trial said rolled back, never kept, and the log says why.
func TestANewEngineThatNeverAnswersIsPutBack(t *testing.T) {
	p, _, args := trialed(t, "silent")
	var asked counted
	started := time.Now()
	_, err := p.Try(context.Background(), asked.trial(), os.Args[0], args, time.Second)
	if failure.From(err).Mode.Code != contract.RolledBack.Code || asked.back.Load() != 1 || asked.kept.Load() != 0 {
		t.Fatalf("answered %v, put back %d times, kept %d times", err, asked.back.Load(), asked.kept.Load())
	}
	if took := time.Since(started); took > 10*time.Second {
		t.Errorf("the trial took %s to give up on a silent build", took)
	}
	if says := log(t, p); !strings.Contains(says, "version 1.1.0 failed its trial, it gave no hello in 1s, and the version before is back") {
		t.Errorf("the log says %q", says)
	}
}

// invariant: a new build that ends before its first hello is put back at once.
func TestANewEngineThatEndsBeforeItsHelloIsPutBack(t *testing.T) {
	p, _, args := trialed(t, "dies")
	var asked counted
	_, err := p.Try(context.Background(), asked.trial(), os.Args[0], args, time.Minute)
	if failure.From(err).Mode.Code != contract.RolledBack.Code || asked.back.Load() != 1 || asked.kept.Load() != 0 {
		t.Fatalf("answered %v, put back %d times, kept %d times", err, asked.back.Load(), asked.kept.Load())
	}
	if says := log(t, p); !strings.Contains(says, "it ended with 7 before its first hello") {
		t.Errorf("the log says %q", says)
	}
}

// invariant: a trial that cannot be put back is its failure, never a rollback.
func TestATrialThatCannotBePutBackIsItsFailure(t *testing.T) {
	p, _, args := trialed(t, "dies")
	stuck := core.Trial{Version: "1.1.0", Kept: func(context.Context) error { return nil }, Back: func(context.Context) error {
		return contract.RollbackFailed.Because("/Applications/.Spwn Next.app.next", errors.New("the disk went away"))
	}}
	_, err := p.Try(context.Background(), stuck, os.Args[0], args, time.Minute)
	if failure.From(err).Mode.Code != contract.RollbackFailed.Code {
		t.Fatalf("answered %v, want the rollback said as failed", err)
	}
	if says := log(t, p); !strings.Contains(says, "could not be put back") {
		t.Errorf("the log says %q", says)
	}
}

// invariant: a new build that answers its first hello is kept, and this process lives as long as it, ending with its
// status once Spwn Next lets go of the stdin they share.
func TestANewEngineThatAnswersIsKept(t *testing.T) {
	p, held, args := trialed(t, "greets")
	var asked counted
	ended := make(chan error, 1)
	var exit int
	go func() {
		var err error
		exit, err = p.Try(context.Background(), asked.trial(), os.Args[0], args, 30*time.Second)
		ended <- err
	}()
	deadline := time.Now().Add(30 * time.Second)
	for asked.kept.Load() == 0 && time.Now().Before(deadline) {
		time.Sleep(20 * time.Millisecond)
	}
	if asked.kept.Load() != 1 || asked.back.Load() != 0 {
		t.Fatalf("kept %d times, put back %d times", asked.kept.Load(), asked.back.Load())
	}
	select {
	case err := <-ended:
		t.Fatalf("the trial ended while the new engine still ran: %v", err)
	default:
	}
	_ = held.Close()
	select {
	case err := <-ended:
		if err != nil || exit != 0 {
			t.Errorf("the trial ended with %d, %v", exit, err)
		}
	case <-time.After(30 * time.Second):
		t.Fatal("the trial outlived the end of its stdin")
	}
	if says := log(t, p); !strings.Contains(says, "version 1.1.0 answered its first hello, and the version before is kept as the way back") {
		t.Errorf("the log says %q", says)
	}
}
