package overview

import (
	"context"

	needing "spwn.sh/core/engine/findings/contract"
	"spwn.sh/core/extension"
	"spwn.sh/core/machine/overview/contract"
	"spwn.sh/core/machine/overview/internal/application"
	"spwn.sh/core/machine/overview/page"
)

// invariant: the core takes its own place on a machine the way an extension does: this page is a `Page` like any
// other, drawn from blocks, and the brick is handed what the needs brick read of a machine and every page that says
// a line. A need it is handed carries its call only as whether `needs fix` runs one: the overview runs nothing.
func Compose(needs func(ctx context.Context, machine string) []needing.Need, briefs []extension.Page) extension.Extension {
	overviews := application.Overviews{Briefs: briefs}
	if needs != nil {
		overviews.Needs = func(ctx context.Context, machine string) []contract.Need {
			read := needs(ctx, machine)
			shown := make([]contract.Need, len(read))
			for i, need := range read {
				shown[i] = contract.Need{ID: need.ID, Check: need.Check, Tone: need.Tone, Says: need.Says, Repair: need.Repair, Fixes: need.Fix != nil && need.From == extension.ThisMac, Unread: need.Unread}
			}
			return shown
		}
	}
	return extension.Extension{
		Name:    "overview",
		Summary: "One read of everything a machine needs from its owner.",
		Calls: []extension.Call{
			extension.Bind(contract.Read, overviews.Read),
			extension.Bind(contract.Brief, overviews.Brief),
		},
		Pages: []extension.Page{{ID: "overview", Title: "Overview", Icon: extension.GridIcon, Order: 1, Pattern: extension.Dashboard, Answers: contract.Read.Name, Acts: []string{page.Fix}, Blocks: page.Overview, Every: page.Every}},
	}
}
