package activity

import (
	"spwn.sh/core/extension"
	"spwn.sh/extensions/activity/contract"
	"spwn.sh/extensions/activity/internal/application"
	"spwn.sh/extensions/activity/internal/infrastructure/kernel"
	"spwn.sh/extensions/activity/page"
)

func Extension() extension.Extension {
	work := application.Work{Meter: kernel.Meter{}}
	return extension.Extension{
		Name:    "activity",
		Summary: "See how hard a machine works, now and over the last hours.",
		Space:   extension.MachineSpace,
		Grants:  []extension.Grant{extension.RunOnMachine},
		Calls:   []extension.Call{extension.Bind(contract.Read, work.Read)},
		Commands: []extension.Command{{Call: contract.Read.Name, On: extension.OnMachine, Bare: true, Far: true, Refuses: []string{"activity.unreadable", "activity.unknown-span"}, Inputs: []extension.Input{
			{Name: "span", As: extension.AsOption, Among: contract.Spans, Default: contract.Spans[0]},
		}}},
		Pages:  []extension.Page{{ID: "activity", Title: "Activity", Icon: extension.PulseIcon, Order: 1, Pattern: extension.Dashboard, Answers: contract.Read.Name, Blocks: page.Activity, Every: page.Every, Brief: work.Brief}},
		Checks: []extension.Check{{Name: "overloaded", Read: work.Overloaded}},
		Jobs:   []extension.Job{{Name: "sample", Run: work.Sample}},

		Histories:     []extension.History{{Name: contract.Samples, Description: "The samples of a machine's activity, the newest last.", Keeps: contract.Kept}},
		Configuration: extension.Configured[contract.Configuration]("How activity is sampled on this host."),
	}
}
