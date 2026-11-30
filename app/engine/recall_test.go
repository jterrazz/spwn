package engine

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"syscall"
	"testing"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/configuration"
	"spwn.sh/core/kernel/failure"
)

// value: the folder of the program's state under a home made for the proof, where the home puts it.
func stated(t *testing.T, made bool) (home, state string) {
	t.Helper()
	home = t.TempDir()
	state = filepath.Join(home, ".local", "state", configuration.Leaf)
	if made {
		if err := os.MkdirAll(state, 0o700); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(filepath.Join(state, configuration.Lock), nil, 0o600); err != nil {
			t.Fatal(err)
		}
	}
	return home, state
}

func TestARecallWithNoFolderMakesNothing(t *testing.T) {
	home, state := stated(t, false)
	handed := 0
	_, done, err := Recall(context.Background(), state, func(_ context.Context, folder int) ([]call.Handler, func() error, error) {
		handed = folder
		return nil, func() error { return nil }, nil
	})
	if err != nil || handed != -1 {
		t.Fatalf("a recall with no folder answered %v, handed %d, want -1", err, handed)
	}
	done()
	if entries, _ := os.ReadDir(home); len(entries) != 0 {
		t.Fatalf("a recall with no folder made %v in the home", entries)
	}
}

func TestARecallBesideAnEngineIsRefusedAndReadsNothing(t *testing.T) {
	_, state := stated(t, true)
	lock, err := os.OpenFile(filepath.Join(state, configuration.Lock), os.O_RDWR, 0)
	if err != nil {
		t.Fatal(err)
	}
	defer lock.Close()
	if err := syscall.Flock(int(lock.Fd()), syscall.LOCK_EX|syscall.LOCK_NB); err != nil {
		t.Fatal(err)
	}
	read := false
	_, _, err = Recall(context.Background(), state, func(context.Context, int) ([]call.Handler, func() error, error) {
		read = true
		return nil, func() error { return nil }, nil
	})
	var e *failure.Error
	if !errors.As(err, &e) || e.Mode.Code != Held.Code || read {
		t.Fatalf("a recall beside an engine answered %v, and read: %v", err, read)
	}
}

func TestARecallReadsInTheFolderUnderTheLockAndLeavesBoth(t *testing.T) {
	_, state := stated(t, true)
	before, err := os.Getwd()
	if err != nil {
		t.Fatal(err)
	}
	lockPath := filepath.Join(state, configuration.Lock)
	var inside string
	var lockedMeanwhile bool
	_, done, err := Recall(context.Background(), state, func(_ context.Context, folder int) ([]call.Handler, func() error, error) {
		inside, _ = os.Getwd()
		other, err := os.OpenFile(lockPath, os.O_RDWR, 0)
		if err != nil {
			return nil, nil, err
		}
		defer other.Close()
		lockedMeanwhile = syscall.Flock(int(other.Fd()), syscall.LOCK_EX|syscall.LOCK_NB) != nil
		if err := os.WriteFile("made", nil, 0o666); err != nil {
			return nil, nil, err
		}
		return nil, func() error { return nil }, nil
	})
	if err != nil {
		t.Fatal(err)
	}
	done()
	if want, _ := filepath.EvalSymlinks(state); inside != want && inside != state {
		t.Errorf("the recall read in %s, not in %s", inside, state)
	}
	if !lockedMeanwhile {
		t.Error("an engine could take the lock while the recall read")
	}
	if info, err := os.Stat(filepath.Join(state, "made")); err != nil || info.Mode().Perm() != 0o600 {
		t.Errorf("what the reader made is not its owner's alone: %v, %v", info, err)
	}
	if now, _ := os.Getwd(); now != before {
		t.Errorf("the recall left the process in %s, not %s", now, before)
	}
	lock, err := os.OpenFile(lockPath, os.O_RDWR, 0)
	if err != nil {
		t.Fatal(err)
	}
	defer lock.Close()
	if err := syscall.Flock(int(lock.Fd()), syscall.LOCK_EX|syscall.LOCK_NB); err != nil {
		t.Error("the recall kept the lock once done")
	}
}
