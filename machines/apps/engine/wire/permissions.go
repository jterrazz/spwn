package wire

import (
	"context"

	"github.com/spf13/cobra"

	enginecalls "github.com/jterrazz/studio-station/apps/engine/engine/calls"
	"github.com/jterrazz/studio-station/apps/engine/engine/feeds"
	"github.com/jterrazz/studio-station/apps/engine/permissions"
	permissionsmacos "github.com/jterrazz/studio-station/apps/engine/permissions/adapter/macos"
	permissionscalls "github.com/jterrazz/studio-station/apps/engine/permissions/calls"
	"github.com/jterrazz/studio-station/apps/engine/surface/cli/kit"
	permissionscmd "github.com/jterrazz/studio-station/apps/engine/surface/cli/permissions"
)

func permissionsCommand(env kit.Env, m machine) *cobra.Command {
	return permissionscmd.Command(permissionscmd.Deps{ThisMachine: m.where}, env)
}

// invariant: the engine's Local Network read is the permissions family's
// probe: the world's under one, macOS's on a Mac, none off it.
func (m machine) localNetwork() func(ctx context.Context) permissions.State {
	if m.world != nil {
		return m.world.localNetwork()
	}
	if m.sys.Env.GOOS() != "darwin" {
		return nil
	}
	return permissionsmacos.LocalNetwork{Sockets: m.sys.Sockets, GOOS: m.sys.Env.GOOS()}.Read
}

// invariant: permissions.list inside the engine is the view of its store;
// a door that is not the engine relays the engine's answer.
func (m machine) permissionsDeps() permissionscalls.Deps {
	views := enginecalls.Projected(feeds.Pages{ThisMachine: m.where})
	return permissionscalls.Deps{Listed: func(ctx context.Context) (permissions.Listing, error) {
		if v, served := enginecalls.Viewed(ctx, views, feeds.ViewPermissions); served {
			listed, _ := v.(permissions.Listing)
			return listed, nil
		}
		var out permissions.Listing
		err := m.engineAPI().do(ctx, permissionscalls.List.Name, struct{}{}, &out)
		return out, err
	}}
}
