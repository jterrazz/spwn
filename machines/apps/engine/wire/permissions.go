package wire

import (
	"context"

	"github.com/spf13/cobra"

	"github.com/jterrazz/studio-station/apps/engine/engine"
	enginecalls "github.com/jterrazz/studio-station/apps/engine/engine/calls"
	"github.com/jterrazz/studio-station/apps/engine/engine/feeds"
	"github.com/jterrazz/studio-station/apps/engine/permissions"
	permissionsmacos "github.com/jterrazz/studio-station/apps/engine/permissions/adapter/macos"
	permissionscalls "github.com/jterrazz/studio-station/apps/engine/permissions/calls"
	"github.com/jterrazz/studio-station/apps/engine/platform/darwin"
	"github.com/jterrazz/studio-station/apps/engine/surface/cli/kit"
	permissionscmd "github.com/jterrazz/studio-station/apps/engine/surface/cli/permissions"
	permissionsask "github.com/jterrazz/studio-station/apps/engine/surface/cli/permissions/ask"
)

func permissionsCommand(env kit.Env, m machine) *cobra.Command {
	return permissionscmd.Command(permissionscmd.Deps{ThisMachine: m.where}, env,
		permissionsask.Command(permissionsask.Deps{ThisMachine: m.where}, env),
	)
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

// invariant: whether this Mac can ask its owner's presence is the
// permissions family's read: the world's under one, LocalAuthentication's
// on a Mac, none off it.
func (m machine) presenceRead() func(ctx context.Context) permissions.State {
	if m.world != nil {
		return m.world.presenceRead()
	}
	if m.sys.Env.GOOS() != "darwin" {
		return nil
	}
	return permissionsmacos.Presence{Askable: darwin.PresenceAskable}.Read
}

// invariant: an engine is over ssh when its own environment carries an ssh
// session's mark; the world says it of its Mac's engine.
func (m machine) overSSH() bool {
	if m.world != nil {
		return m.world.overSSH()
	}
	return m.vars["SSH_CONNECTION"] != ""
}

// invariant: permissions.list inside the engine is the view of its store;
// a door that is not the engine relays the engine's answer. What an app
// tells and what the owner asks go to the engine that holds the reads.
func (m machine) permissionsDeps() permissionscalls.Deps {
	views := enginecalls.Projected(feeds.Pages{ThisMachine: m.where})
	return permissionscalls.Deps{
		Listed: func(ctx context.Context) (permissions.Listing, error) {
			if v, served := enginecalls.Viewed(ctx, views, feeds.ViewPermissions); served {
				listed, _ := v.(permissions.Listing)
				return listed, nil
			}
			var out permissions.Listing
			err := m.engineAPI().do(ctx, permissionscalls.List.Name, struct{}{}, &out)
			return out, err
		},
		Told: func(ctx context.Context, id permissions.ID, s permissions.State) (permissions.Read, error) {
			var out permissions.Read
			err := m.engineAPI().do(ctx, engine.CallTellPermission, engine.PermissionIn{ID: id, State: s}, &out)
			return out, err
		},
		Asked: func(ctx context.Context, id permissions.ID) (permissions.Read, bool, bool, error) {
			var out engine.PermissionAsked
			err := m.engineAPI().do(ctx, engine.CallAskPermission, engine.PermissionIn{ID: id}, &out)
			return out.Read, out.Asked, out.OverSSH, err
		},
	}
}
