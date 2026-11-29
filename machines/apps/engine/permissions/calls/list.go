package calls

import (
	"context"

	"github.com/jterrazz/studio-station/apps/engine/core/call"
	"github.com/jterrazz/studio-station/apps/engine/permissions"
)

type Deps struct {
	// value: This Mac's permissions as its engine holds them: inside the
	// engine, the view of the same name; elsewhere, the engine's answer.
	Listed func(ctx context.Context) (permissions.Listing, error)
}

var List = call.Call[Deps, struct{}, permissions.Listing]{
	// invariant: ADR-105: the permissions are the engine's to read, so the
	// call is answered from the engine's store, the view permissions.list,
	// and never reads macOS itself.
	Name: "permissions.list", Where: call.InEngine, Applies: permissions.OnAMac,
	Run: func(ctx context.Context, d Deps, _ struct{}, _ call.Progress) (permissions.Listing, error) {
		return d.Listed(ctx)
	},
}

func All(d Deps) []call.Handler {
	return []call.Handler{call.Bind(List, d)}
}
