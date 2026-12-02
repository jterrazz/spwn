package root

import (
	"context"
	"encoding/json"
	"errors"
	"io"

	"spwn.sh/core/engine/system/contract"
)

// value: root on a host, the owner's Mac or one he added: one authorization per plan, asked of the owner through the
// program that draws the question, held by a child started for that plan alone, and given back at the plan's end.
// Nothing is installed, no rule of sudo is edited, and no password is kept.
type Host struct {
	// value: what starts the child of one plan, `internal root-plan` of this same program.
	Start func(ctx context.Context) (Child, error)
	// value: the program sudo runs to ask the owner, handed the question as its one word, whose answer it reads; the
	// face that draws it names it. Empty is no face that asks, and every plan is refused.
	Askpass string
}

// value: the child of one plan, as the engine holds it: what it is written, what it answers, and its exit, which
// says whether it gave the rights back.
type Child struct {
	In   io.WriteCloser
	Out  io.Reader
	Wait func() error
}

// value: one plan holds root on a host at a time: the one place it is held.
var held = make(chan struct{}, 1)

// invariant: the engine never holds sudo's ticket: without a terminal, sudo keys it to the process that ran it, so
// it is asked and used by a child started for this plan alone, and it dies with that child. Only one plan holds root
// at a time; another waits for it to end. The question names every admin step of the plan and its exact command
// before any runs; it is asked once, and a refusal gives back whatever was given and runs nothing.
func (h Host) Authorize(ctx context.Context, steps []contract.Admin) (contract.Authorized, error) {
	if err := sound(steps); err != nil {
		return nil, err
	}
	if h.Askpass == "" || h.Start == nil {
		return nil, contract.RootRefused.Of(question(steps))
	}
	select {
	case held <- struct{}{}:
	case <-ctx.Done():
		return nil, contract.RootRefused.Because(question(steps), ctx.Err())
	}
	child, err := h.Start(ctx)
	if err != nil {
		<-held
		return nil, contract.RootRefused.Because(question(steps), err)
	}
	given := &hostRoot{child: child, reads: json.NewDecoder(child.Out), steps: steps}
	answered, err := given.ask(request{Askpass: h.Askpass, Steps: wire(steps)})
	if err == nil && answered.Refused {
		err = errors.New("the owner did not give the rights")
	}
	if err != nil {
		_ = given.End(ctx)
		return nil, contract.RootRefused.Because(question(steps), err)
	}
	return given, nil
}

type hostRoot struct {
	child Child
	reads *json.Decoder
	steps []contract.Admin
	ended bool
}

func (h *hostRoot) ask(asked request) (answer, error) {
	if err := json.NewEncoder(h.child.In).Encode(asked); err != nil {
		return answer{}, err
	}
	var answered answer
	if err := h.reads.Decode(&answered); err != nil {
		return answer{}, err
	}
	if answered.Error != "" {
		return answer{}, errors.New(answered.Error)
	}
	return answered, nil
}

// invariant: a command runs in the plan's child, behind `sudo -n --`, which runs it by the authorization given or
// fails, and never asks; one that is not an admin step of the plan is refused on both sides of the pipe.
func (h *hostRoot) Run(ctx context.Context, command contract.Command) (contract.Ran, error) {
	if h.ended || !authorized(h.steps, command) {
		return contract.Ran{}, contract.RootRefused.Of(command.Program)
	}
	answered, err := h.ask(request{Run: slicesOf(command)})
	switch {
	case err != nil:
		return contract.Ran{}, contract.Failed.Because(command.Program, err)
	case answered.Refused:
		return contract.Ran{}, contract.RootRefused.Of(command.Program)
	}
	return contract.Ran{Output: answered.Output, Errors: answered.Errors, Exit: answered.Exit}, nil
}

// invariant: it gives the authorization back even when the plan was interrupted: the child is told the plan ended,
// gives the rights back, and exits; an exit that says it could not is said, and the plan's hold on root ends either
// way.
func (h *hostRoot) End(context.Context) error {
	if h.ended {
		return nil
	}
	h.ended = true
	defer func() { <-held }()
	closed := h.child.In.Close()
	if exited := h.child.Wait(); exited != nil || closed != nil {
		return contract.RootKept.Because(program, errors.Join(closed, exited))
	}
	return nil
}

func slicesOf(command contract.Command) []string {
	return append([]string{command.Program}, command.Args...)
}
