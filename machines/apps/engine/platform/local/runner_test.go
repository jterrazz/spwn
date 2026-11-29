package local

import (
	"bytes"
	"context"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
	"testing"
	"time"
)

func TestReapKillsOnlyTheProcessThatWasRecorded(t *testing.T) {
	dir := t.TempDir()
	cmd := exec.Command("/bin/sleep", "30")
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	if err := cmd.Start(); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = syscall.Kill(-cmd.Process.Pid, syscall.SIGKILL); _ = cmd.Wait() })
	file := filepath.Join(dir, strconv.Itoa(cmd.Process.Pid))
	r := &runner{}

	start, err := StartOf(cmd.Process.Pid)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(file, []byte(start+"1\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	if n := r.Reap(dir); n != 0 || syscall.Kill(cmd.Process.Pid, 0) != nil {
		t.Fatalf("a pid whose start does not match was killed (%d)", n)
	}

	if err := os.WriteFile(file, []byte(start+"\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	if n := r.Reap(dir); n != 1 {
		t.Fatalf("the recorded process was not killed (%d)", n)
	}
	if _, err := os.Stat(file); !os.IsNotExist(err) {
		t.Fatal("the record outlives its reap")
	}
}

func TestACommandSilentPastItsAnswerBoundIsStoppedWithWhatItStarted(t *testing.T) {
	var said bytes.Buffer
	r := &runner{dirs: []string{"/bin"}, stdout: &said, stderr: &said}
	start := time.Now()

	_, err := r.Attach(context.Background(), Cmd{Name: "sh", Args: []string{"-c", "sleep 30 & sleep 30"}, Answer: 200 * time.Millisecond}, ToStderr)

	if !errors.Is(err, ErrSilent) || time.Since(start) > 4*time.Second {
		t.Fatalf("a silent command ran %s and ended as %v", time.Since(start), err)
	}
}

func TestACommandWhoseAnswerBoundPassesBeforeItHasStartedIsStillStopped(t *testing.T) {
	var said bytes.Buffer
	r := &runner{dirs: []string{"/bin"}, stdout: &said, stderr: &said}
	start := time.Now()

	_, err := r.Attach(context.Background(), Cmd{Name: "sh", Args: []string{"-c", "sleep 8 & sleep 8"}, Answer: time.Nanosecond}, ToStderr)

	if !errors.Is(err, ErrSilent) || time.Since(start) > 4*time.Second {
		t.Fatalf("a silent command ran %s and ended as %v", time.Since(start), err)
	}
}

func TestAReadPastItsBoundEndsWithWhatItStartedThoughItHoldsThePipes(t *testing.T) {
	r := &runner{dirs: []string{"/bin"}}
	start := time.Now()

	out, err := r.Output(context.Background(), Cmd{Name: "sh", Args: []string{"-c", "sleep 30 & echo $!; sleep 30"}, Timeout: time.Second})

	if took := time.Since(start); err == nil || took > 3*time.Second {
		t.Fatalf("a read bound to 1 s ran %s and ended as %v", took, err)
	}
	left, err := strconv.Atoi(strings.TrimSpace(out.Stdout))
	if err != nil {
		t.Fatalf("the background sleep's pid did not read: %q", out.Stdout)
	}
	deadline := time.Now().Add(2 * time.Second)
	for syscall.Kill(left, 0) == nil {
		if time.Now().After(deadline) {
			t.Fatalf("the sleep the read started outlives it (pid %d)", left)
		}
		time.Sleep(50 * time.Millisecond)
	}
}

func TestAnUnattendedCommandEndsWithWhatItStartedAtTheEndOfItsContext(t *testing.T) {
	// invariant: an unattended command whose grandchild holds its output
	// open ends within its grace once its context ends, and the grandchild
	// with it, as an apt-get behind sudo must.
	dir := t.TempDir()
	pidFile := filepath.Join(dir, "pid")
	r := &runner{dirs: []string{"/bin"}, stdout: &bytes.Buffer{}, stderr: &bytes.Buffer{}}
	ctx, cancel := context.WithTimeout(context.Background(), 200*time.Millisecond)
	defer cancel()
	start := time.Now()

	_, err := r.Attach(ctx, Cmd{Name: "sh", Args: []string{"-c", "sleep 60 & echo $! > " + pidFile + "; sleep 60"}, Unattended: true}, ToStderr)

	if took := time.Since(start); err == nil || took > stopGrace+3*time.Second {
		t.Fatalf("an unattended command cut at 200 ms ran %s and ended as %v", took, err)
	}
	body, err := os.ReadFile(pidFile)
	if err != nil {
		t.Fatal(err)
	}
	left, err := strconv.Atoi(strings.TrimSpace(string(body)))
	if err != nil {
		t.Fatalf("the background sleep's pid did not read: %q", body)
	}
	deadline := time.Now().Add(stopGrace + 2*time.Second)
	for syscall.Kill(left, 0) == nil {
		if time.Now().After(deadline) {
			t.Fatalf("the sleep the command started outlives it (pid %d)", left)
		}
		time.Sleep(50 * time.Millisecond)
	}
}

func TestACommandThatAnswersInTimeMayThenTakeItsTime(t *testing.T) {
	var said bytes.Buffer
	r := &runner{dirs: []string{"/bin"}, stdout: &said, stderr: &said}

	ran, err := r.Attach(context.Background(), Cmd{Name: "sh", Args: []string{"-c", "echo Downloading; sleep 1"}, Answer: 300 * time.Millisecond}, ToStderr)

	if err != nil || ran.ExitCode != 0 || !strings.Contains(said.String(), "Downloading") {
		t.Fatalf("an answering command was stopped: %v %+v %q", err, ran, said.String())
	}
}

func TestAChildThatCtrlCEndedIsAnInterruptionBeforeAnyContextIsCancelled(t *testing.T) {
	var said bytes.Buffer
	r := &runner{dirs: []string{"/bin"}, stdout: &said, stderr: &said}

	for name, script := range map[string]string{"signaled": "kill -INT $$; sleep 5", "said 130": "exit 130"} {
		ran, err := r.Attach(context.Background(), Cmd{Name: "sh", Args: []string{"-c", script}}, ToStderr)
		if !errors.Is(err, context.Canceled) || ran.ExitCode != -1 {
			t.Fatalf("%s: a Ctrl-C'd child ended as %v %+v", name, err, ran)
		}
	}
	ran, err := r.Attach(context.Background(), Cmd{Name: "sh", Args: []string{"-c", "exit 3"}}, ToStderr)
	if err != nil || ran.ExitCode != 3 {
		t.Fatalf("an ordinary failure must stay one: %v %+v", err, ran)
	}
}

func TestAChildGivenAnEnvironmentHasItAloneAndIsFoundOnItsPath(t *testing.T) {
	// invariant: a command run within an environment station built is the
	// one that environment's PATH finds, and it sees nothing of the
	// environment station was started with.
	started, given := t.TempDir(), t.TempDir()
	for _, dir := range []string{started, given} {
		script := "#!/bin/sh\necho " + filepath.Base(dir) + " \"$KEPT\" \"$DROPPED\"\n"
		tool := filepath.Join(dir, "tool")
		if err := os.WriteFile(tool, []byte(script), 0o600); err != nil {
			t.Fatal(err)
		}
		if err := os.Chmod(tool, 0o700); err != nil { //nolint:gosec // value: a program the lookup finds must be executable.
			t.Fatal(err)
		}
	}
	run := NewSearching([]string{"PATH=" + started, "DROPPED=x", "STATION_SYSTEM_DIRS="}, nil, nil, nil, Search{}, Invoking{}).Run
	within := run.Within([]string{"PATH=" + given, "KEPT=k"})

	if found, _ := within.LookPath("tool"); found != filepath.Join(given, "tool") {
		t.Errorf("tool is looked up at %q; want the given PATH's", found)
	}
	out, err := within.Output(context.Background(), Command("tool"))
	if want := filepath.Base(given) + " k"; err != nil || strings.TrimSpace(out.Stdout) != want {
		t.Errorf("the child printed %q (%v); want %q", out.Stdout, err, want)
	}
}

func TestALogPastItsCapIsKeptAsItsPreviousGenerationAndStartedAgain(t *testing.T) {
	dir := t.TempDir()
	log := filepath.Join(dir, "station-build-linux.log")
	old := bytes.Repeat([]byte("x"), logCap+1)
	if err := os.WriteFile(log, old, 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "station-build-linux.1.log"), []byte("older"), 0o600); err != nil {
		t.Fatal(err)
	}
	files, err := appendTo([]string{log})
	if err != nil {
		t.Fatal(err)
	}
	_, _ = files.writer().Write([]byte("new run\n"))
	files.close()
	if got, _ := os.ReadFile(log); string(got) != "new run\n" {
		t.Errorf("the log reads %d bytes, want the new run's line alone", len(got))
	}
	if got, _ := os.ReadFile(filepath.Join(dir, "station-build-linux.1.log")); !bytes.Equal(got, old) {
		t.Errorf("the previous generation holds %d bytes, want the %d of the log it replaced", len(got), len(old))
	}
}

func TestALogUnderItsCapIsAppendedToAsBefore(t *testing.T) {
	log := filepath.Join(t.TempDir(), "claude.log")
	for _, line := range []string{"first\n", "second\n"} {
		files, err := appendTo([]string{log})
		if err != nil {
			t.Fatal(err)
		}
		_, _ = files.writer().Write([]byte(line))
		files.close()
	}
	if got, _ := os.ReadFile(log); string(got) != "first\nsecond\n" {
		t.Errorf("the log reads %q, want both runs", got)
	}
}
