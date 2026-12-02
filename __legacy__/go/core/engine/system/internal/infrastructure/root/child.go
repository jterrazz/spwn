package root

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"os"
	"os/exec"
	"os/signal"
	"syscall"

	"spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/failure"
)

// value: one line the engine writes to the child of a plan: first the plan's admin steps and the program that asks,
// then one admin step to run.
type request struct {
	Askpass string   `json:"askpass,omitempty"`
	Steps   []step   `json:"steps,omitempty"`
	Run     []string `json:"run,omitempty"`
}

type step struct {
	Does string   `json:"does"`
	Run  []string `json:"run"`
}

// value: one line the child answers.
type answer struct {
	Refused bool   `json:"refused,omitempty"`
	Error   string `json:"error,omitempty"`
	Output  string `json:"output,omitempty"`
	Errors  string `json:"errors,omitempty"`
	Exit    int    `json:"exit,omitempty"`
}

func wire(steps []contract.Admin) []step {
	written := make([]step, len(steps))
	for i, admin := range steps {
		written[i] = step{Does: admin.Does, Run: slicesOf(admin.Command)}
	}
	return written
}

func unwire(written []step) []contract.Admin {
	steps := make([]contract.Admin, 0, len(written))
	for _, one := range written {
		if len(one.Run) == 0 {
			steps = append(steps, contract.Admin{Does: one.Does})
			continue
		}
		steps = append(steps, contract.Admin{Does: one.Does, Command: contract.Command{Program: one.Run[0], Args: one.Run[1:]}})
	}
	return steps
}

// invariant: the child of one plan, the only process that holds sudo's ticket. It reads the plan's admin steps
// first and asks for the rights once with `sudo -A -v`, its question built here from the steps it will run; then it
// runs one admin step a line behind `sudo -n --`, and only one of those steps, word for word. It gives the ticket
// back with `sudo -k` however it ends: at the end of what it reads, on a refusal, and on a failure.
func Serve(ctx context.Context, programs contract.Runner, in io.Reader, out io.Writer) (err error) {
	defer func() {
		if kept := forget(programs); kept != nil {
			err = errors.Join(err, kept)
		}
	}()
	reads, writes := json.NewDecoder(in), json.NewEncoder(out)
	var asked request
	if err := reads.Decode(&asked); err != nil {
		return err
	}
	steps := unwire(asked.Steps)
	if err := sound(steps); err != nil || asked.Askpass == "" || len(steps) == 0 {
		return writes.Encode(answer{Refused: true})
	}
	ran, err := programs.Run(ctx, contract.Command{Program: program, Args: []string{"-A", "-p", question(steps), "-v"}, Env: []string{"SUDO_ASKPASS=" + asked.Askpass}})
	if err != nil || ran.Exit != 0 {
		return writes.Encode(answer{Refused: true})
	}
	if err := writes.Encode(answer{}); err != nil {
		return err
	}
	for {
		var next request
		switch err := reads.Decode(&next); {
		case errors.Is(err, io.EOF):
			return nil
		case err != nil:
			return err
		}
		if err := writes.Encode(run(ctx, programs, steps, next.Run)); err != nil {
			return err
		}
	}
}

func run(ctx context.Context, programs contract.Runner, steps []contract.Admin, words []string) answer {
	if len(words) == 0 {
		return answer{Refused: true}
	}
	command := contract.Command{Program: words[0], Args: words[1:]}
	if !authorized(steps, command) {
		return answer{Refused: true}
	}
	sudo, err := argv(command, "-n")
	if err != nil {
		return answer{Refused: true}
	}
	ran, err := programs.Run(ctx, contract.Command{Program: program, Args: sudo})
	if err != nil {
		return answer{Error: err.Error()}
	}
	return answer{Output: ran.Output, Errors: ran.Errors, Exit: ran.Exit}
}

// invariant: a signal that ends the child gives the ticket back before it exits, as its end does.
func Process(ctx context.Context, programs contract.Runner, in io.Reader, out io.Writer, signals <-chan os.Signal) error {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	served := make(chan error, 1)
	go func() { served <- Serve(ctx, programs, in, out) }()
	select {
	case err := <-served:
		return err
	case got := <-signals:
		cancel()
		return errors.Join(contract.Interrupted.Of(got.String()), forget(programs))
	}
}

// value: the signals that end the child of a plan.
func Signals() <-chan os.Signal {
	signals := make(chan os.Signal, 1)
	signal.Notify(signals, os.Interrupt, syscall.SIGTERM, syscall.SIGHUP)
	return signals
}

// invariant: whatever ticket of sudo the user holds on this computer is given back; a computer with no sudo holds
// none.
func Forget(ctx context.Context, programs contract.Runner) error {
	ran, err := programs.Run(context.WithoutCancel(ctx), contract.Command{Program: program, Args: []string{"-k"}})
	var missing *failure.Error
	switch {
	case errors.As(err, &missing) && missing.Mode.Code == contract.NoProgram.Code:
		return nil
	case err != nil:
		return contract.RootKept.Because(program, err)
	case ran.Exit != 0:
		return contract.RootKept.Of(program)
	}
	return nil
}

func forget(programs contract.Runner) error {
	return Forget(context.Background(), programs)
}

// value: the start of the child of one plan: this same program, `internal root-plan`, given nothing of the engine's
// environment, its question and its answers on its two pipes.
func Spawn(ctx context.Context) (Child, error) {
	self, err := os.Executable()
	if err != nil {
		return Child{}, err
	}
	child := exec.CommandContext(context.WithoutCancel(ctx), self, "internal", "root-plan")
	child.Env = []string{}
	in, err := child.StdinPipe()
	if err != nil {
		return Child{}, err
	}
	out, err := child.StdoutPipe()
	if err != nil {
		return Child{}, err
	}
	if err := child.Start(); err != nil {
		return Child{}, err
	}
	return Child{In: in, Out: out, Wait: child.Wait}, nil
}
