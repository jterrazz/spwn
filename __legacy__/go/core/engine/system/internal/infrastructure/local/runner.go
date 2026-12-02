package local

import (
	"bytes"
	"context"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"syscall"
	"time"

	"spwn.sh/core/engine/system/contract"
)

// value: the most a program says when its command names no bound.
const defaultMost = 1 << 20

// value: the programs of this computer, each run in a session of its own, so that it has no terminal to ask through
// and ends with everything it started.
type Runner struct{}

// invariant: a command is resolved on its own PATH, started in a session of its own, whose process group it leads,
// with its environment alone, its input and nothing more to read, and no controlling terminal, so it cannot open the engine's `/dev/tty`
// to ask a password or an answer; and the group is ended when it exits, when its context ends, and when it says more
// than its bound; so Run returns with nothing it started left, even a child that holds its pipes.
func (Runner) Run(ctx context.Context, command contract.Command) (contract.Ran, error) {
	program, err := resolve(command)
	if err != nil {
		return contract.Ran{}, err
	}
	most := command.Most
	if most <= 0 {
		most = defaultMost
	}
	said := &bounded{most: most}
	child := exec.Command(program, command.Args...)
	child.Env = append([]string{}, command.Env...)
	child.Dir = command.Dir
	child.Stdout, child.Stderr = said.into(&said.output), said.into(&said.errors)
	if !command.Input.Empty() {
		child.Stdin = bytes.NewReader(command.Input.Reveal())
	}
	child.SysProcAttr = &syscall.SysProcAttr{Setsid: true}
	child.WaitDelay = time.Second
	if err := child.Start(); err != nil {
		return contract.Ran{}, contract.Failed.Because(command.Program, err)
	}
	group := child.Process.Pid
	end := func() { _ = syscall.Kill(-group, syscall.SIGKILL) }
	said.arm(end)
	stopped := context.AfterFunc(ctx, end)
	err = child.Wait()
	stopped()
	end()
	ran := contract.Ran{Output: said.output.String(), Errors: said.errors.String()}
	var exit *exec.ExitError
	switch {
	case said.over():
		return contract.Ran{}, contract.TooLoud.Of(command.Program)
	case ctx.Err() != nil:
		return contract.Ran{}, contract.Interrupted.Because(command.Program, ctx.Err())
	case errors.As(err, &exit):
		if status, ok := exit.Sys().(syscall.WaitStatus); ok && status.Signaled() {
			if status.Signal() == syscall.SIGINT {
				return contract.Ran{}, contract.Interrupted.Of(command.Program)
			}
			return contract.Ran{}, contract.Failed.Because(command.Program, err)
		}
		ran.Exit = exit.ExitCode()
	case err != nil && !errors.Is(err, exec.ErrWaitDelay):
		return contract.Ran{}, contract.Failed.Because(command.Program, err)
	}
	return ran, nil
}

// invariant: a bare name is found on the PATH the command is given, never on the engine's; a path is taken only
// whole, from the root; what is found is a plain file that runs.
func resolve(command contract.Command) (string, error) {
	name := command.Program
	if strings.Contains(name, "/") {
		if !filepath.IsAbs(name) || !runs(name) {
			return "", contract.NoProgram.Of(name)
		}
		return name, nil
	}
	for _, variable := range command.Env {
		folders, isPath := strings.CutPrefix(variable, "PATH=")
		if !isPath {
			continue
		}
		for _, folder := range filepath.SplitList(folders) {
			if candidate := filepath.Join(folder, name); filepath.IsAbs(folder) && runs(candidate) {
				return candidate, nil
			}
		}
	}
	return "", contract.NoProgram.Of(name)
}

func runs(file string) bool {
	info, err := os.Stat(file)
	return err == nil && info.Mode().IsRegular() && info.Mode().Perm()&0o111 != 0
}

// value: what a program says, kept to its bound in all, its two streams together; past it, the group is ended.
type bounded struct {
	mu             sync.Mutex
	most, kept     int
	overflowed     bool
	output, errors strings.Builder
	loud           func()
}

type stream struct {
	b    *bounded
	into *strings.Builder
}

func (b *bounded) into(builder *strings.Builder) stream { return stream{b: b, into: builder} }

func (b *bounded) arm(end func()) {
	b.mu.Lock()
	defer b.mu.Unlock()
	b.loud = end
	if b.overflowed {
		end()
	}
}

func (b *bounded) over() bool {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.overflowed
}

func (s stream) Write(data []byte) (int, error) {
	s.b.mu.Lock()
	defer s.b.mu.Unlock()
	if s.b.overflowed {
		return len(data), nil
	}
	if s.b.kept+len(data) > s.b.most {
		s.b.overflowed = true
		if s.b.loud != nil {
			s.b.loud()
		}
		return len(data), nil
	}
	s.b.kept += len(data)
	s.into.WriteString(string(data))
	return len(data), nil
}
