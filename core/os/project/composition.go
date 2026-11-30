package project

import (
	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/os/project/contract"
	"spwn.sh/core/os/project/internal/application"
	"spwn.sh/core/os/project/internal/application/gateway"
	"spwn.sh/core/os/project/internal/infrastructure/files"
)

// value: the Agent space as the program hands it to the project.
type Agents = gateway.Agents

// invariant: the brick answers on no machine: it is handed the files of the folder Spwn runs in, through the door
// below that folder, and every file of a project it reads or writes goes through it; what it renders or makes of an
// agent it is handed, and it names no brick of the Agent space.
func Compose(folder system.Files, agents Agents) []call.Handler {
	projects := application.Projects{Files: files.Folder{Files: folder}, Agents: agents}
	return []call.Handler{
		call.Bind(contract.List, projects.List),
		call.Bind(contract.Show, projects.Show),
		call.BindPlan(contract.Create, projects.Create, projects.CreatePlan),
		call.Bind(contract.PlanOf, projects.Plan),
		call.BindPlan(contract.Apply, projects.Apply, projects.ApplyPlan),
		call.Bind(contract.Diff, projects.Diff),
	}
}
