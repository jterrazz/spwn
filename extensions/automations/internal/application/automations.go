package application

import (
	"context"
	"fmt"
	"slices"
	"strings"

	"spwn.sh/core/extension"
	"spwn.sh/extensions/automations/contract"
	"spwn.sh/extensions/automations/internal/domain"
)

var (
	listed = []string{"launchctl", "list"}
	number = []string{"id", "-u"}
)

// value: the exit of a shell asked for a program it does not have.
const noProgram = 127

func List(ctx context.Context, machine extension.Machine, _ contract.ListInput) (contract.Automations, error) {
	jobs, err := read(ctx, machine)
	if err != nil {
		return contract.Automations{}, err
	}
	shown := contract.Automations{Machine: machine.Name(), Automations: make([]contract.Automation, len(jobs))}
	for i, job := range jobs {
		shown.Automations[i] = contract.Automation{Label: job.Label, Group: job.Group, Run: job.Run, PID: job.PID, Exit: job.Exit}
	}
	return shown, nil
}

// invariant: a job is removed only when its label is one the job manager lists for the machine's user and is not
// Spwn's own; it is taken out of the user's own domain, then its file is deleted by `rm` from the home, the folder a
// command starts in, under a path below it that never climbs. Nothing runs as root: a job of the whole system is refused
// with the line its administrator types.
func Remove(ctx context.Context, machine extension.Machine, in contract.RemoveInput) (contract.Removed, error) {
	if domain.Own(in.Label) {
		return contract.Removed{}, contract.SpwnsOwn.Of(in.Label)
	}
	jobs, err := read(ctx, machine)
	if err != nil {
		return contract.Removed{}, err
	}
	if !slices.ContainsFunc(jobs, func(job domain.Job) bool { return job.Label == in.Label }) {
		return contract.Removed{}, contract.NotYours.Of(fmt.Sprintf("%s: %s: a job of the whole system is removed by its administrator, who types `%s`", machine.Name(), in.Label, domain.SystemRemoval(in.Label)))
	}
	file, err := domain.File(in.Label)
	if err != nil {
		return contract.Removed{}, contract.NotRemoved.Because(machine.Name(), err)
	}
	uid, err := said(ctx, machine, number)
	if err != nil {
		return contract.Removed{}, err
	}
	if err := ran(ctx, machine, "launchctl", "bootout", "gui/"+uid+"/"+in.Label); err != nil {
		return contract.Removed{}, err
	}
	if err := ran(ctx, machine, "rm", "-f", file); err != nil {
		return contract.Removed{}, err
	}
	return contract.Removed{Machine: machine.Name(), Label: in.Label}, nil
}

// value: the line a machine says to a program, trimmed; a program that does not answer is unread.
func said(ctx context.Context, machine extension.Machine, command []string) (string, error) {
	answered, err := machine.Run(ctx, command...)
	switch {
	case err != nil:
		return "", contract.Unreadable.Because(machine.Name(), err)
	case answered.Exit != 0 || strings.TrimSpace(answered.Output) == "":
		return "", contract.Unreadable.Of(fmt.Sprintf("%s: `%s` answered exit %d", machine.Name(), strings.Join(command, " "), answered.Exit))
	}
	return strings.TrimSpace(answered.Output), nil
}

func ran(ctx context.Context, machine extension.Machine, command ...string) error {
	answered, err := machine.Run(ctx, command...)
	switch {
	case err != nil:
		return contract.NotRemoved.Because(machine.Name(), err)
	case answered.Exit != 0:
		return contract.NotRemoved.Of(fmt.Sprintf("%s: `%s` answered exit %d", machine.Name(), strings.Join(command, " "), answered.Exit))
	}
	return nil
}

// invariant: a machine whose shell has no `launchctl` has no job manager of a Mac, and is refused.
func read(ctx context.Context, machine extension.Machine) ([]domain.Job, error) {
	answered, err := machine.Run(ctx, listed...)
	switch {
	case err != nil:
		return nil, contract.Unreadable.Because(machine.Name(), err)
	case answered.Exit == noProgram:
		return nil, contract.NoJobManager.Of(machine.Name())
	case answered.Exit != 0:
		return nil, contract.Unreadable.Of(fmt.Sprintf("%s: `launchctl list` answered exit %d", machine.Name(), answered.Exit))
	}
	jobs, err := domain.Read(answered.Output)
	if err != nil {
		return nil, contract.Unreadable.Because(machine.Name(), err)
	}
	return jobs, nil
}
