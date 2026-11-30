package application

import (
	"context"
	"errors"
	"path"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/os/workflow/contract"
	"spwn.sh/core/os/workflow/internal/domain"
)

// value: the most a workflow's file may weigh.
const mostFile = 1 << 20

// value: the workflows of one project, kept as files below its folder, reached through the door alone.
type Workflows struct {
	// value: the folder of the project, an absolute path, whose `workflows` folder holds one file per workflow.
	Project string
	// value: the door's files below a folder.
	Open func(root string) (system.Files, error)
	// value: how a workflow's file is read.
	Read func(data []byte) (domain.Said, error)
	// value: whether the project has an agent of that name, asked of the brick that owns the agents.
	Known func(ctx context.Context, agent string) (bool, error)
	// value: the placing of an agent on a machine, asked of the brick that owns the agents: `agents.start`.
	Place func(ctx context.Context, agent, machine string) error
}

// invariant: what the door refuses is said in the words of the workflows: a link, a second name, another owner or an
// open folder is unsafe, and anything else failed.
func said(subject string, err error) error {
	var known *failure.Error
	if errors.As(err, &known) {
		switch known.Mode.Code {
		case system.Link.Code, system.TwoNames.Code, system.NotOwner.Code, system.OpenFolder.Code, system.NotAFile.Code:
			return contract.Unsafe.Because(subject, err)
		}
	}
	return contract.FilesFailed.Because(subject, err)
}

func is(err error, mode failure.Mode) bool {
	var known *failure.Error
	return errors.As(err, &known) && known.Mode.Code == mode.Code
}

// invariant: a workflow is reached by a name the domain takes, and only once its file is a plain file of the
// project's workflows that says `kind: workflow`, starts by one trigger held inside the project, and names an agent
// of the project; nothing is placed before all of it holds.
func (w Workflows) reach(ctx context.Context, name string) (contract.Ran, error) {
	if !domain.Named(name) {
		return contract.Ran{}, contract.BadName.Of(name)
	}
	files, err := w.Open(w.Project)
	if err != nil {
		return contract.Ran{}, said(w.Project, err)
	}
	read, err := files.Read(ctx, domain.At(name), mostFile)
	switch {
	case is(err, system.NoFile), is(err, system.NoFolder):
		return contract.Ran{}, contract.NotFound.Of(name)
	case err != nil:
		return contract.Ran{}, said(name, err)
	}
	workflow, err := w.Read(read.Bytes)
	if err != nil || !workflow.Is() {
		return contract.Ran{}, contract.NotFound.Of(name)
	}
	trigger, ok := workflow.Trigger()
	if !ok {
		return contract.Ran{}, contract.BadTrigger.Of(name)
	}
	known, err := w.Known(ctx, workflow.Agent)
	switch {
	case err != nil:
		return contract.Ran{}, contract.FilesFailed.Because(workflow.Agent, err)
	case !known:
		return contract.Ran{}, contract.NoAgent.Of(workflow.Agent)
	}
	return contract.Ran{Workflow: name, Fired: domain.ByHand, Trigger: trigger, Agent: workflow.Agent, Machine: workflow.Machine, File: path.Join(w.Project, domain.At(name))}, nil
}

// invariant: a run asked by hand places the workflow's agent on its machine through `agents.start`, as its trigger
// would, and answers once it is placed; a refusal of the placing is the run's, with its cause.
func (w Workflows) Run(ctx context.Context, in contract.RunInput) (contract.Ran, error) {
	ran, err := w.reach(ctx, in.Workflow)
	if err != nil {
		return contract.Ran{}, err
	}
	if err := w.Place(ctx, ran.Agent, ran.Machine); err != nil {
		return contract.Ran{}, contract.NotPlaced.Because(ran.Machine, err)
	}
	return ran, nil
}

func (w Workflows) Plan(ctx context.Context, in contract.RunInput) (call.Plan, error) {
	ran, err := w.reach(ctx, in.Workflow)
	if err != nil {
		return call.Plan{}, err
	}
	return call.Plan{Steps: []string{"place the agent " + ran.Agent + " on the machine " + ran.Machine}, Writes: []string{}}, nil
}
