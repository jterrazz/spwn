package workflow

import (
	"context"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/os/workflow/contract"
	"spwn.sh/core/os/workflow/internal/application"
	"spwn.sh/core/os/workflow/internal/infrastructure/manifest"
)

// value: whether the project has an agent of that name, which the program asks the agent brick.
type Known func(ctx context.Context, agent string) (bool, error)

// value: the placing of an agent on a machine, which the program asks the agent brick, `agents.start`.
type Place func(ctx context.Context, agent, machine string) error

// value: whose the files of the folder are, which the program asks the project brick: the name of the project the
// folder is, or empty outside one.
type Whose func(ctx context.Context) (project string, err error)

// value: the calls of the workflows kept in the folder, an absolute path, each file read through the door open hands
// for a folder; whose they are, which agents the project has, and how one is placed on a machine.
func Compose(folder string, open func(root string) (system.Files, error), whose Whose, known Known, place Place) []call.Handler {
	workflows := application.Workflows{Project: folder, Open: open, Read: manifest.Read, Known: known, Place: place, Whose: whose}
	return []call.Handler{
		call.Bind(contract.List, workflows.List),
		call.BindPlan(contract.Run, workflows.Run, workflows.Plan),
	}
}
