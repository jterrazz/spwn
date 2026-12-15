package design

import "spwn.sh/core/extension"

func Extension() extension.Extension {
	return extension.Extension{
		Name:    "design",
		Summary: "Hold the design of a project: its marks, its values, and the pages that show them.",
		Space:   extension.OSSpace,
		Outline: &extension.Outline{
			Pages: []extension.Outlined{{ID: "design", Title: "Design", Icon: extension.ShapesIcon, Order: 2}},
			Awaits: []string{
				"a project the handle is called for, since a call of the API is answered for one machine",
				"its calls, which are not designed: it has no command until it declares one",
			},
		},
	}
}
