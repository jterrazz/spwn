package storage

import (
	"spwn.sh/core/extension"
	"spwn.sh/extensions/storage/contract"
	"spwn.sh/extensions/storage/internal/application"
	"spwn.sh/extensions/storage/internal/infrastructure/local"
)

func Extension() extension.Extension {
	disk := application.Disk{Images: local.Host{}}
	return extension.Extension{
		Name:    "storage",
		Summary: "See what a machine keeps, and free what it can rebuild.",
		Space:   extension.MachineSpace,
		Grants:  []extension.Grant{extension.RunOnMachine, extension.HostFiles},
		Calls: []extension.Call{
			extension.Bind(contract.UsageOf, disk.Usage),
			extension.Bind(contract.Free, disk.Free),
		},
		Keys:   []extension.Key{extension.KeyOf("storage", disk.Plan)},
		Tabs:   []extension.Tab{{ID: "storage", Title: "Storage", Answers: contract.UsageOf.Name, Display: "storage"}},
		Checks: []extension.Check{{Name: "nearly-full", Read: disk.NearlyFull}},

		Configuration: extension.Configured[contract.Configuration]("How storage runs on this host."),
	}
}
