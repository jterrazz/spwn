package application

import (
	"context"
	"errors"
	"path"
	"slices"
	"strings"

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
	// value: the name of the project the folder is, or empty outside one, where the workflows are the owner's own
	// Library's.
	Whose func(ctx context.Context) (string, error)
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

// invariant: the list reads each file of the project's workflows once, in the order of their names, and asks nothing
// of another brick: a workflow is its file's agent, machine and trigger, and a file no run would reach, a link, a name
// no workflow takes, a file the door refuses, another kind or no one trigger, is a row that says why. A project with
// no `workflows` folder lists none.
func (w Workflows) List(ctx context.Context, _ contract.ListInput) (contract.Workflows, error) {
	files, err := w.Open(w.Project)
	if err != nil {
		return contract.Workflows{}, said(w.Project, err)
	}
	project, err := w.Whose(ctx)
	if err != nil {
		return contract.Workflows{}, contract.FilesFailed.Because(w.Project, err)
	}
	listed, err := files.List(ctx, domain.Folder)
	switch {
	case is(err, system.NoFolder):
		return contract.Workflows{Workflows: []contract.Workflow{}, Project: project}, nil
	case err != nil:
		return contract.Workflows{}, said(domain.Folder, err)
	}
	workflows := []contract.Workflow{}
	for _, each := range listed {
		name, found := domain.Of(each)
		if !found {
			continue
		}
		read, err := files.Read(ctx, domain.Folder+"/"+each, mostFile)
		switch {
		case is(err, system.NotAFile), is(err, system.NoFile):
			continue
		case is(err, system.Link):
			workflows = append(workflows, contract.Workflow{Name: name, Unreached: "a link, which is never followed"})
			continue
		case !domain.Named(name):
			workflows = append(workflows, contract.Workflow{Name: name, Unreached: "a name no workflow takes, which no command reaches"})
			continue
		case err != nil:
			workflows = append(workflows, contract.Workflow{Name: name, Unreached: "a file the door does not read: a second name, another owner's, or past its bound"})
			continue
		}
		workflow, err := w.Read(read.Bytes)
		if err != nil || !workflow.Is() {
			workflows = append(workflows, contract.Workflow{Name: name, Unreached: "a file that is no workflow's"})
			continue
		}
		trigger, ok := workflow.Trigger()
		if !ok {
			workflows = append(workflows, contract.Workflow{Name: name, Agent: workflow.Agent, Machine: workflow.Machine, Unreached: "no one trigger: a clock or a folder of the project it watches"})
			continue
		}
		workflows = append(workflows, contract.Workflow{Name: name, Agent: workflow.Agent, Machine: workflow.Machine, Trigger: trigger})
	}
	slices.SortFunc(workflows, func(a, b contract.Workflow) int { return strings.Compare(a.Name, b.Name) })
	return contract.Workflows{Workflows: workflows, Project: project}, nil
}

func (w Workflows) Plan(ctx context.Context, in contract.RunInput) (call.Plan, error) {
	ran, err := w.reach(ctx, in.Workflow)
	if err != nil {
		return call.Plan{}, err
	}
	return call.Plan{Steps: []string{"place the agent " + ran.Agent + " on the machine " + ran.Machine}, Writes: []string{}}, nil
}
