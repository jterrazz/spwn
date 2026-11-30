package local

import (
	"context"
	"errors"
	"os"
	"os/exec"
	"syscall"

	"spwn.sh/core/engine/system/contract"
)

// value: the programs of this computer run at the terminal of this process, on the three streams it was started
// with.
type Attended struct {
	In, Out, Err *os.File
}

// invariant: a command is resolved as Run resolves it and handed its environment alone. It stays in the process group
// of this process, on its streams, so it reads the terminal the person types at, and a signal the terminal sends, an
// interrupt included, reaches it as it reaches this process: the context is not what ends it, the person is. Its exit
// status is the answer; a program that could not start, or was ended by a signal, is an error.
func (a Attended) Attend(ctx context.Context, command contract.Command) (int, error) {
	if ctx.Err() != nil {
		return 0, contract.Interrupted.Because(command.Program, ctx.Err())
	}
	program, err := resolve(command)
	if err != nil {
		return 0, err
	}
	child := exec.Command(program, command.Args...)
	child.Env = append([]string{}, command.Env...)
	child.Dir = command.Dir
	child.Stdin, child.Stdout, child.Stderr = a.In, a.Out, a.Err
	err = child.Run()
	var exit *exec.ExitError
	switch {
	case errors.As(err, &exit):
		if status, ok := exit.Sys().(syscall.WaitStatus); ok && status.Signaled() {
			return 0, contract.Interrupted.Because(command.Program, err)
		}
		return exit.ExitCode(), nil
	case err != nil:
		return 0, contract.Failed.Because(command.Program, err)
	}
	return 0, nil
}
