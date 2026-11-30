package sandbox

import (
	"context"

	"spwn.sh/core/agent/sandbox/contract"
	"spwn.sh/core/agent/sandbox/internal/application"
	"spwn.sh/core/agent/sandbox/internal/infrastructure/manifest"
	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/call"
)

// value: whose the files of the folder are, which the program asks the project brick: the name of the project the
// folder is, or empty outside one.
type Whose func(ctx context.Context) (project string, err error)

// value: whether the project has an agent of that name, which the program asks the agent brick.
type Known func(ctx context.Context, agent string) (bool, error)

// value: whether this host has a machine of that name, which the program asks the machine brick.
type There func(ctx context.Context, machine string) (bool, error)

// value: the calls of the sandboxes kept in the folder, an absolute path, each file read and written through the
// door open hands for a folder, whose they are, which agents they may hold, and which machines they may be on.
func Compose(folder string, open func(root string) (system.Files, error), whose Whose, known Known, there There) []call.Handler {
	sandboxes := application.Sandboxes{Project: folder, Open: open, Manifests: manifest.YAML{}, Whose: whose, Known: known, There: there}
	return []call.Handler{
		call.Bind(contract.List, sandboxes.List),
		call.Bind(contract.Show, sandboxes.Show),
		call.Bind(contract.Create, sandboxes.Create),
		call.Bind(contract.Enter, sandboxes.Enter),
		call.BindFollow(contract.LogsOf, sandboxes.Logs),
		call.Bind(contract.Edit, sandboxes.Edit),
		call.Bind(contract.Delete, sandboxes.Delete),
	}
}
