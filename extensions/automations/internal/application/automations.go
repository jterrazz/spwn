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

// invariant: every job is judged, then the list says whole the groups that need the owner, and every other group as
// its count, unless it is asked for all.
func List(ctx context.Context, machine extension.Machine, in contract.ListInput) (contract.Automations, error) {
	jobs, err := read(ctx, machine)
	if err != nil {
		return contract.Automations{}, err
	}
	shown := contract.Automations{Machine: machine.Name(), Automations: []contract.Automation{}, Folded: []contract.Folded{}}
	counted := map[string]int{}
	for _, job := range jobs {
		if in.All != "true" && !slices.Contains(domain.Unfolded, job.Group) {
			counted[job.Group]++
			continue
		}
		shown.Automations = append(shown.Automations, contract.Automation{Label: job.Label, Group: job.Group, App: job.App, Run: job.Run, PID: job.PID, Exit: job.Exit})
	}
	for _, group := range domain.Groups {
		if counted[group] > 0 {
			shown.Folded = append(shown.Folded, contract.Folded{Group: group, Jobs: counted[group]})
		}
	}
	return shown, nil
}

// invariant: a job is removed only when its label is one the job manager lists for the machine's user and is neither
// Spwn Next's own nor one the released Spwn owns on the machine, in any case of its letters, each refused in that
// order before anything runs, since Spwn Next's id opens inside the released Spwn's bundle, and when its file is a
// plain file of one name right in the user's
// `~/Library/LaunchAgents`, read through the one door of files with no link followed, before anything runs: a job of
// every user from `/Library/LaunchAgents`, a link, a linked folder or a file that is not there is refused, and nothing
// is stopped. Then it is taken out of the user's own domain, and its file removed through the same door as it was
// read. Nothing runs as root: a job of the whole system is refused with the line its administrator types.
func Remove(ctx context.Context, machine extension.Machine, in contract.RemoveInput) (contract.Removed, error) {
	if domain.Own(in.Label) {
		return contract.Removed{}, contract.SpwnsOwn.Of(in.Label)
	}
	if machine.Released().Owns(in.Label) {
		return contract.Removed{}, contract.Released.Of(in.Label)
	}
	jobs, err := read(ctx, machine)
	if err != nil {
		return contract.Removed{}, err
	}
	if !slices.ContainsFunc(jobs, func(job domain.Job) bool { return job.Label == in.Label }) {
		return contract.Removed{}, contract.NotYours.Of(machine.Name() + ": " + in.Label)
	}
	file, err := domain.File(in.Label)
	if err != nil {
		return contract.Removed{}, contract.Outside.Because(machine.Name(), err)
	}
	if _, err := machine.Read(ctx, domain.Folder, file); err != nil {
		return contract.Removed{}, contract.Outside.Because(machine.Name()+": "+in.Label, err)
	}
	uid, err := said(ctx, machine, number)
	if err != nil {
		return contract.Removed{}, err
	}
	if err := ran(ctx, machine, "launchctl", "bootout", "gui/"+uid+"/"+in.Label); err != nil {
		return contract.Removed{}, err
	}
	if err := machine.Remove(ctx, domain.Folder, file); err != nil {
		return contract.Removed{}, contract.NotRemoved.Because(machine.Name()+": "+in.Label, err)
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

// invariant: a machine whose shell has no `launchctl` has no job manager of a Mac, and is refused. A job is an orphan
// when its file, in the user's `~/Library/LaunchAgents`, names a program that is not installed; a job whose file is
// not read there, on a machine the engine holds no door to among them, is not judged an orphan.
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
	for i, job := range jobs {
		jobs[i] = domain.Judge(job, gone(ctx, machine, job), machine.Released().Owns(job.Label))
	}
	return domain.Sorted(jobs), nil
}

func gone(ctx context.Context, machine extension.Machine, job domain.Job) bool {
	file, err := domain.File(job.Label)
	if err != nil || domain.Own(job.Label) {
		return false
	}
	plist, err := machine.Read(ctx, domain.Folder, file)
	if err != nil {
		return false
	}
	program := domain.Program(plist)
	if !strings.HasPrefix(program, "/") {
		return false
	}
	there, err := machine.Installed(ctx, program)
	return err == nil && !there
}
