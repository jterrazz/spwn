package local_test

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"strconv"
	"testing"

	"golang.org/x/sys/unix"

	"spwn.sh/core/engine/system/contract"
	"spwn.sh/core/engine/system/internal/infrastructure/local"
	"spwn.sh/core/kernel/failure"
)

// value: the three streams of a terminal, as files of the run: what the person typed, and what was said on each
// stream.
func streams(t *testing.T, typed string) (local.Attended, func() (string, string)) {
	t.Helper()
	place := t.TempDir()
	in := filepath.Join(place, "in")
	if err := os.WriteFile(in, []byte(typed), 0o600); err != nil {
		t.Fatal(err)
	}
	var files []*os.File
	for _, name := range []string{"in", "out", "err"} {
		file, err := os.OpenFile(filepath.Join(place, name), os.O_RDWR|os.O_CREATE, 0o600)
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { _ = file.Close() })
		files = append(files, file)
	}
	said := func() (string, string) {
		out, _ := os.ReadFile(filepath.Join(place, "out"))
		errs, _ := os.ReadFile(filepath.Join(place, "err"))
		return string(out), string(errs)
	}
	return local.Attended{In: files[0], Out: files[1], Err: files[2]}, said
}

// invariant: a program run at the terminal reads what the person types and says what it says on the streams of this
// process, stays in its process group, is found on the PATH of its own environment, and answers with its exit status.
func TestAProgramAtTheTerminalTakesItsStreamsAndAnswersItsStatus(t *testing.T) {
	place := t.TempDir()
	install(t, filepath.Join(place, "bin", "editor"), "#!/bin/sh\nread typed\nprintf '%s %s' \"$typed\" \"$1\"\nprintf '%s' \"$(ps -o pgid= -p $$ | tr -d ' ')\" >&2\nexit 3\n")
	attended, said := streams(t, "macbook\n")
	exit, err := attended.Attend(context.Background(), contract.Command{Program: "editor", Args: []string{"preferences.yaml"}, Env: []string{"PATH=" + filepath.Join(place, "bin") + ":/bin:/usr/bin"}})
	out, errs := said()
	if err != nil || exit != 3 || out != "macbook preferences.yaml" {
		t.Errorf("exit %d, err %v, out %q", exit, err, out)
	}
	if group, _ := unix.Getpgid(0); errs != strconv.Itoa(group) {
		t.Errorf("the program ran in the process group %q, not %d", errs, group)
	}
}

// invariant: a bare name is found on the PATH of the command alone; one that is nowhere there is no program, and nothing
// runs.
func TestAProgramAtTheTerminalIsFoundOnItsOwnPathAlone(t *testing.T) {
	attended, _ := streams(t, "")
	_, err := attended.Attend(context.Background(), contract.Command{Program: "sh", Env: []string{"PATH=" + t.TempDir()}})
	if got := failure.From(err).Mode.Code; got != contract.NoProgram.Code {
		t.Errorf("got %q, %v", got, err)
	}
}

// invariant: a program ended by a signal is an error, never a status; and a context ended before it starts runs
// nothing.
func TestAProgramAtTheTerminalEndedBySignalIsAnError(t *testing.T) {
	place := t.TempDir()
	install(t, filepath.Join(place, "killed"), "#!/bin/sh\nkill -TERM $$\n")
	attended, _ := streams(t, "")
	if _, err := attended.Attend(context.Background(), contract.Command{Program: filepath.Join(place, "killed")}); failure.From(err).Mode.Code != contract.Interrupted.Code {
		t.Errorf("killed: %v", err)
	}
	ended, cancel := context.WithCancel(context.Background())
	cancel()
	install(t, filepath.Join(place, "touches"), "#!/bin/sh\n: > '"+filepath.Join(place, "ran")+"'\n")
	if _, err := attended.Attend(ended, contract.Command{Program: filepath.Join(place, "touches")}); !errors.Is(err, context.Canceled) {
		t.Errorf("ended: %v", err)
	}
	if _, err := os.Stat(filepath.Join(place, "ran")); !errors.Is(err, os.ErrNotExist) {
		t.Errorf("the program ran with its context ended: %v", err)
	}
}
