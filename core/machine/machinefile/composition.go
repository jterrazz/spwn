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
// was given and the files of the project, through the door below its folder; it reaches for none of them.
func Compose(project system.Files, keys []extension.Key) extension.Extension {
	machinefiles := application.Machinefiles{Files: files.Project{Files: project}, Keys: keys}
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
