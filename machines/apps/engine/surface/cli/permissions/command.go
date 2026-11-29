package permissionscmd

import (
	"context"

	"github.com/spf13/cobra"

	"github.com/jterrazz/studio-station/apps/engine/core/call"
	"github.com/jterrazz/studio-station/apps/engine/page"
	pagepermissions "github.com/jterrazz/studio-station/apps/engine/pages/permissions"
	permissionscalls "github.com/jterrazz/studio-station/apps/engine/permissions/calls"
	"github.com/jterrazz/studio-station/apps/engine/surface/cli/kit"
)

type Deps struct {
	ThisMachine page.Context
}

func Command(d Deps, env kit.Env, children ...*cobra.Command) *cobra.Command {
	cmd := kit.Command(kit.Leaf[struct{}]{
		Use:     "permissions",
		Short:   "What macOS lets Spwn do on this Mac, as its engine read it",
		Example: "  station permissions\n  station permissions --on mac-mini\n  station permissions --json",
		Group:   kit.Machine,
		Read:    func(*struct{}) bool { return true },
		Pages:   true,
		Run: func(ctx context.Context, _ *struct{}, io kit.IO) error {
			out, err := call.Invoke(ctx, env.Calls, env.Target(), permissionscalls.List, struct{}{}, nil)
			if err != nil {
				return err
			}
			return io.Page(pagepermissions.Page(out, d.ThisMachine), pagepermissions.Document{Schema: permissionscalls.List.Schema(), Listing: out})
		},
	}, env)
	cmd.AddCommand(children...)
	return cmd
}
