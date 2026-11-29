package activity

import (
	"spwn.sh/core/extension"
	"spwn.sh/extensions/activity/contract"
	"spwn.sh/extensions/activity/internal/application"
	"spwn.sh/extensions/activity/internal/infrastructure/linux"
)

func Extension() extension.Extension {
	work := application.Work{Meter: linux.Meter{}}
	return extension.Extension{
		Name:    "activity",
		Summary: "See how hard a machine works, now and over the last hours.",
		Space:   extension.MachineSpace,
		Grants:  []extension.Grant{extension.RunOnMachine},
		Calls:   []extension.Call{extension.Bind(contract.Read, work.Read)},
		Commands: []extension.Command{{Call: contract.Read.Name, On: extension.OnMachine, Bare: true, Far: true, Refuses: []string{"activity.unreadable"}, Inputs: []extension.Input{
			{Name: "history", As: extension.AsSwitch, Owed: true},
		}}},
		Tabs:    []extension.Tab{{ID: "activity", Title: "Activity", Answers: contract.Read.Name, Display: "activity"}},
		Checks:  []extension.Check{{Name: "overloaded", Read: work.Overloaded}},
		Glances: []extension.Glance{{Name: "busy", Title: "Activity", Read: work.Glance}},
		Jobs:    []extension.Job{{Name: "sample", Run: work.Sample}},

		Histories:     []extension.History{{Name: contract.Samples, Keeps: contract.Kept}},
		Configuration: extension.Configured[contract.Configuration]("How activity is sampled on this host."),
	}
}
