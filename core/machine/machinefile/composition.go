package machinefile

import (
	"context"
	"encoding/json"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/extension"
	"spwn.sh/core/machine/machinefile/contract"
	"spwn.sh/core/machine/machinefile/internal/application"
	"spwn.sh/core/machine/machinefile/internal/infrastructure/files"
)

// invariant: the brick gives its calls through the same API an extension does, and is handed every key the program
// was given, the files of the project, through the door below its folder, and the port of root of each machine; it
// reaches for none of them. With no port, a plan with an admin step is refused.
func Compose(project system.Files, keys []extension.Key, root func(ctx context.Context, machine extension.Machine) (system.RootPort, error)) extension.Extension {
	machinefiles := application.Machinefiles{Files: files.Project{Files: project}, Keys: keys, Root: root}
	return extension.Extension{
		Name:    "machinefile",
		Summary: "The file that declares a machine, read key by key, planned and applied.",
		Grants:  []extension.Grant{extension.RunOnMachine},
		Histories: []extension.History{
			{Name: contract.Follows, Description: "The Machinefile a machine follows, by its path, the last one it was made to follow.", Keeps: 1},
			{Name: contract.Applies, Description: "What an apply of a Machinefile last brought under each key, the bound of a removal.", Keeps: 1},
			{Name: contract.Nights, Description: "The last night the nightly update of a followed Machinefile took, and the hour it was set to then.", Keeps: 1},
		},
		Jobs: []extension.Job{{Name: "nightly", Run: machinefiles.Nightly}},
		Calls: []extension.Call{
			extension.Bind(contract.PlanOf, machinefiles.Plan),
			extension.Bind(contract.Apply, machinefiles.Apply),
			extension.Bind(contract.Update, machinefiles.Update),
			extension.Bind(contract.DiffOf, machinefiles.Diff),
			extension.Bind(contract.Follow, machinefiles.Follow),
			extension.Bind(contract.Unfollow, machinefiles.Unfollow),
			extension.Bind(contract.Validate, machinefiles.Validate),
			extension.Bind(contract.Explain, machinefiles.Explain),
			extension.Bind(contract.List, machinefiles.List),
		},
	}
}

// value: what the file a machine follows declares under one key, read through the handle of this brick on that
// machine, which `open` answers: the file's name and the document under the key; follows is false for a machine that
// follows no file. The key is the asker's: this brick names none.
func Declared(project system.Files, open func(ctx context.Context, machine string) (extension.Machine, error)) func(ctx context.Context, machine, key string) (string, json.RawMessage, bool, error) {
	machinefiles := application.Machinefiles{Files: files.Project{Files: project}}
	return func(ctx context.Context, machine, key string) (string, json.RawMessage, bool, error) {
		handle, err := open(ctx, machine)
		if err != nil {
			return "", nil, false, err
		}
		return machinefiles.Declared(ctx, handle, key)
	}
}
