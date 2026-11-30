package storage

import (
	"time"

	"spwn.sh/core/extension"
	"spwn.sh/extensions/storage/contract"
	"spwn.sh/extensions/storage/internal/application"
	"spwn.sh/extensions/storage/internal/infrastructure/local"
	"spwn.sh/extensions/storage/page"
)

// value: how long `du` may take to size one cache before it is named too slow.
const sizing = 30 * time.Second

func Extension() extension.Extension {
	disk := application.Disk{Images: local.Host{}, Bound: sizing}
	return extension.Extension{
		Name:    "storage",
		Summary: "See what a machine keeps, free what it can rebuild, and erase what the home of This Mac keeps.",
		Space:   extension.MachineSpace,
		Grants:  []extension.Grant{extension.RunOnMachine, extension.HostFiles},
		Calls: []extension.Call{
			extension.Bind(contract.UsageOf, disk.Usage),
			extension.Bind(contract.Free, disk.Free),
			extension.Bind(contract.Erase, disk.Erase),
		},
		Commands: []extension.Command{
			{Call: contract.UsageOf.Name, On: extension.OnMachine, Bare: true, Far: true, Refuses: []string{"storage.unreadable"}, Inputs: []extension.Input{
				{Name: "all", As: extension.AsSwitch, Owed: true},
			}},
			{Call: contract.Free.Name, On: extension.OnMachine, Question: extension.Question{Title: "Free this space?", Detail: "What the machine can rebuild is deleted from its disk.", Loses: "Caches and downloads, which are fetched or built again."}, Far: true, Plans: true, Confirms: true, Refuses: []string{"storage.unreadable", "storage.not-freed"}, Inputs: []extension.Input{
				{Name: "plugin", As: extension.AsArgument, Of: "plugins", Many: true, Owed: true},
			}},
			{Call: contract.Erase.Name, On: extension.OnMachine, Refuses: []string{"storage.no-data", "storage.linked", "storage.no-home", "storage.not-erased"}, Question: extension.Question{Title: "Erase the data of this plugin?", Detail: "What the plugin keeps in the home of This Mac is deleted.", Loses: "Its data, which nothing rebuilds."}, Plans: true, Names: true, Inputs: []extension.Input{
				{Name: "plugin", As: extension.AsArgument, Of: "plugins", Required: true},
			}},
			{Call: "storage.move", On: extension.OnDevice, Refuses: []string{}, Plans: true, Owed: true, Inputs: []extension.Input{
				{Name: "folder", As: extension.AsArgument, Takes: extension.TakesPath, Required: true},
			}},
		},
		Keys:   []extension.Key{extension.KeyOf("storage", disk.Plan)},
		Pages:  []extension.Page{{ID: "storage", Title: "Storage", Icon: extension.DatabaseIcon, Order: 2, Pattern: extension.Dashboard, Answers: contract.UsageOf.Name, Blocks: page.Storage}},
		Checks: []extension.Check{{Name: "nearly-full", Read: disk.NearlyFull}},

		Configuration: extension.Configured[contract.Configuration]("How storage runs on this host."),
	}
}
