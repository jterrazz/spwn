package permissionsask

import (
	"context"

	"github.com/spf13/cobra"

	"github.com/jterrazz/studio-station/apps/engine/core/call"
	"github.com/jterrazz/studio-station/apps/engine/page"
	pagepermissions "github.com/jterrazz/studio-station/apps/engine/pages/permissions"
	"github.com/jterrazz/studio-station/apps/engine/permissions"
	permissionscalls "github.com/jterrazz/studio-station/apps/engine/permissions/calls"
	"github.com/jterrazz/studio-station/apps/engine/surface/cli/kit"
)

type Deps struct {
	ThisMachine page.Context
}

type Input struct{ ID string }

func Command(d Deps, env kit.Env) *cobra.Command {
	// invariant: asking is typed by the owner, never run for him: macOS
	// asks once, on this Mac's screen, and only System Settings moves the
	// answer after.
	return kit.Command(kit.Leaf[Input]{
		Use:     "ask <permission>",
		Short:   "Have macOS ask you for a permission the engine holds, on this Mac's screen",
		Example: "  station permissions ask local-network",
		Args:    cobra.ExactArgs(1),
		Bind: func(in *Input, args []string) error {
			in.ID = args[0]
			return nil
		},
		Run: func(ctx context.Context, in *Input, io kit.IO) error {
			out, err := call.Invoke(ctx, env.Calls, env.Target(), permissionscalls.Ask, permissionscalls.AskIn{ID: permissions.ID(in.ID)}, nil)
			if err != nil {
				return err
			}
			return io.Page(pagepermissions.Asked(out, d.ThisMachine), out)
		},
	}, env)
}
