package project

import (
	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/os/project/contract"
	"spwn.sh/core/os/project/internal/application"
	"spwn.sh/core/os/project/internal/infrastructure/files"
)

// invariant: the brick answers on no machine: it is handed the files of the folder Spwn runs in, through the door
// below that folder, and every file of a project it reads or writes goes through it.
func Compose(folder system.Files) []call.Handler {
	projects := application.Projects{Files: files.Folder{Files: folder}}
	return []call.Handler{
		call.Bind(contract.List, projects.List),
		call.Bind(contract.Show, projects.Show),
		call.BindPlan(contract.Create, projects.Create, projects.CreatePlan),
		call.Bind(contract.PlanOf, projects.Plan),
		call.BindPlan(contract.Apply, projects.Apply, projects.ApplyPlan),
		call.Bind(contract.Diff, projects.Diff),
	}
}
