package specbook

import "spwn.sh/core/extension"

func Extension() extension.Extension {
	return extension.Extension{
		Name:    "specbook",
		Summary: "Read the specifications of a project: what each one says, and where each line is proved.",
		Space:   extension.OSSpace,
		Outline: &extension.Outline{
			Pages: []extension.Outlined{{ID: "specbook", Title: "Specs", Icon: extension.ChecklistIcon, Order: 1}},
			Awaits: []string{
				"a project the handle is called for, since a call of the API is answered for one machine",
				"its calls, which are not designed: it has no command until it declares one",
			},
		},
	}
}
