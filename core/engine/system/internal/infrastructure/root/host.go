package root

import (
	"context"
	"slices"
	"strings"

	"spwn.sh/core/engine/system/contract"
)

// value: the program a host reaches root by, at the path macOS ships it, never one found on a path.
const program = "/usr/bin/sudo"

// value: root on a host, the owner's Mac or one he added: one authorization per plan, asked of the owner through the
// program that draws the question, and given back at the plan's end. Nothing is installed, no rule of sudo is
// edited, and no password is kept.
type Host struct {
	Programs contract.Runner
	// value: the program sudo runs to ask the owner, handed the question as its one word, whose answer it reads; the
	// face that draws it names it. Empty is no face that asks, and every plan is refused.
	Askpass string
}

// invariant: the question names every admin step of the plan before any runs; it is asked once, and a refusal gives
// back whatever was given and runs nothing.
func (h Host) Authorize(ctx context.Context, steps []string) (contract.Authorized, error) {
	listed := strings.Join(steps, "; ")
	if h.Askpass == "" {
		return nil, contract.RootRefused.Of(listed)
	}
	ran, err := h.Programs.Run(ctx, contract.Command{Program: program, Args: []string{"-A", "-p", question(steps), "-v"}, Env: []string{"SUDO_ASKPASS=" + h.Askpass}})
	if err != nil || ran.Exit != 0 {
		given := &hostRoot{programs: h.Programs}
		_ = given.End(ctx)
		if err == nil {
			return nil, contract.RootRefused.Of(listed)
		}
		return nil, contract.RootRefused.Because(listed, err)
	}
	return &hostRoot{programs: h.Programs}, nil
}

// value: the question sudo hands the program that asks, with its own escapes taken as words.
func question(steps []string) string {
	said := "Spwn asks the rights of an administrator for this plan alone, to " + strings.Join(steps, "; ") + ". Password: "
	return strings.ReplaceAll(said, "%", "%%")
}

type hostRoot struct {
	programs contract.Runner
	ended    bool
}

// invariant: a command runs behind `sudo -n`, which runs it by the authorization given or fails, and never asks.
func (h *hostRoot) Run(ctx context.Context, command contract.Command) (contract.Ran, error) {
	if h.ended {
		return contract.Ran{}, contract.RootRefused.Of(command.Program)
	}
	return h.programs.Run(ctx, contract.Command{Program: program, Args: slices.Concat([]string{"-n", command.Program}, command.Args), Dir: command.Dir, Env: command.Env, Most: command.Most})
}

// invariant: it gives the authorization back even when the plan was interrupted.
func (h *hostRoot) End(ctx context.Context) error {
	if h.ended {
		return nil
	}
	h.ended = true
	ran, err := h.programs.Run(context.WithoutCancel(ctx), contract.Command{Program: program, Args: []string{"-k"}})
	switch {
	case err != nil:
		return contract.RootKept.Because(program, err)
	case ran.Exit != 0:
		return contract.RootKept.Of(program)
	}
	return nil
}
