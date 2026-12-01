package awake

import (
	"spwn.sh/core/extension"
	"spwn.sh/extensions/awake/contract"
	"spwn.sh/extensions/awake/internal/application"
	"spwn.sh/extensions/awake/page"
)

func Extension() extension.Extension {
	awake := application.New()
	return extension.Extension{
		Name:    "awake",
		Summary: "Keep a machine from sleeping while work runs on it, and say when it is kept.",
		Space:   extension.MachineSpace,
		Grants:  []extension.Grant{extension.RunOnMachine, extension.RunAsRoot},
		Admin:   admin(),
		Calls: []extension.Call{
			extension.Bind(contract.Show, awake.Show),
			extension.Bind(contract.Keep, awake.Keep),
			extension.Bind(contract.Off, awake.Off),
		},
		Commands: []extension.Command{
			{Call: contract.Show.Name, On: extension.OnMachine, Bare: true, Far: true, Refuses: []string{"awake.follows-its-mac", "awake.not-a-mac", "awake.unreadable"}},
			{Call: contract.Keep.Name, On: extension.OnMachine, Plans: true, Far: true, Refuses: []string{"awake.follows-its-mac", "awake.out-of-bounds", "awake.lid-refused", "awake.lid-not-held", "awake.no-battery", "awake.unplugged", "awake.battery-low", "awake.not-a-mac", "awake.unreadable"}, Inputs: []extension.Input{
				{Name: "for", As: extension.AsArgument, Takes: extension.TakesDuration, Required: true},
				{Name: "lid", As: extension.AsSwitch},
				{Name: "battery", As: extension.AsSwitch},
			}},
			{Call: contract.Off.Name, On: extension.OnMachine, Plans: true, Far: true, Refuses: []string{"awake.follows-its-mac", "awake.not-kept", "awake.not-a-mac", "awake.unreadable"}},
		},
		Pages:     []extension.Page{{ID: "awake", Title: "Awake", Icon: extension.SunIcon, Order: 5, Pattern: extension.Dashboard, Answers: contract.Show.Name, Acts: []string{contract.Keep.Name, contract.Off.Name}, Blocks: page.Awake, Brief: awake.Brief}},
		Jobs:      []extension.Job{{Name: "guard", Run: awake.Guard}},
		Histories: []extension.History{{Name: application.Ends, Description: "Why each keep-awake of the machine ended.", Keeps: 50}, {Name: application.Lid, Description: "Whether a hold of the lid may still be set, its last word alone.", Keeps: 1}},
		Opens:     awake.Opens,
		Ends:      awake.Ends,
	}
}

// value: why the writes of `pmset` cannot be said: macOS keeps the power settings of the system in a file it names.
const power = "pmset writes the power settings of the system where macOS keeps them"

// value: the two plans, each asked of the engine by its name and never run here, a new value at each call that no
// one holds to change.
func admin() []extension.AdminPlan {
	return []extension.AdminPlan{
		{Name: application.HoldLid, Does: []extension.Step{extension.WritesUnknown("keep the Mac awake with its lid closed", []string{"pmset", "-a", "disablesleep", "1"}, power).AsRoot()}},
		{Name: application.FreeLid, Does: []extension.Step{extension.WritesUnknown("let the Mac sleep again when its lid closes", []string{"pmset", "-a", "disablesleep", "0"}, power).AsRoot()}},
	}
}
