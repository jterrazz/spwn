package machinefile

import (
	"spwn.sh/core/extension"
	"spwn.sh/core/machine/machinefile/contract"
	"spwn.sh/core/machine/machinefile/internal/application"
	"spwn.sh/core/machine/machinefile/internal/infrastructure/files"
)

// invariant: the brick gives its calls through the same API an extension does, and is handed every key the program
// was given; it reaches for neither.
func Compose(project string, keys []extension.Key) extension.Extension {
	machinefiles := application.Machinefiles{Files: files.Project{Root: project}, Keys: keys}
	return extension.Extension{
		Name:      "machinefile",
		Summary:   "The file that declares a machine, read key by key, planned and applied.",
		Grants:    []extension.Grant{extension.RunOnMachine},
		Histories: []extension.History{{Name: contract.Follows, Description: "The Machinefile a machine follows, the last one applied to it.", Keeps: 1}},
		Calls: []extension.Call{
			extension.Bind(contract.PlanOf, machinefiles.Plan),
			extension.Bind(contract.Apply, machinefiles.Apply),
		},
	}
}
