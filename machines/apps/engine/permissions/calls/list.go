package calls

import (
	"context"

	"github.com/jterrazz/studio-station/apps/engine/core/call"
	"github.com/jterrazz/studio-station/apps/engine/core/fail"
	"github.com/jterrazz/studio-station/apps/engine/permissions"
)

type Deps struct {
	// value: This Mac's permissions as its engine holds them: inside the
	// engine, the view of the same name; elsewhere, the engine's answer.
	Listed func(ctx context.Context) (permissions.Listing, error)
	Told   func(ctx context.Context, id permissions.ID, s permissions.State) (permissions.Read, error)
	Asked  func(ctx context.Context, id permissions.ID) (read permissions.Read, asked, overSSH bool, err error)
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

type ReportIn struct {
	ID    permissions.ID    `json:"id"`
	State permissions.State `json:"state"`
}

var Report = call.Call[Deps, ReportIn, permissions.Read]{
	// invariant: macOS tells a permission's state only to the app it
	// charges, so the window and the menu bar tell the engine what they
	// read of theirs and the engine keeps it as told. Nothing else is taken:
	// a permission the engine reads itself, one no process can read, or a
	// state that is the engine's own judgement is refused.
	Name: "permissions.report", Where: call.InEngine, Applies: permissions.OnAMac,
	Errors: []fail.Code{permissions.NotReported},
	Run: func(ctx context.Context, d Deps, in ReportIn, _ call.Progress) (permissions.Read, error) {
		if !in.ID.Reports(in.State) {
			return permissions.Read{}, permissions.Refusal(permissions.NotReported, in.ID, permissions.WhyNotReported(in.ID, in.State))
		}
		return d.Told(ctx, in.ID, in.State)
	},
}

type AskIn struct {
	ID permissions.ID `json:"id"`
}

var Ask = call.Call[Deps, AskIn, permissions.Read]{
	// invariant: the owner's gesture, and the only way Spwn makes macOS
	// ask: the engine asks for what it holds itself, and answers
	// cannot-ask-here, with why and who asks instead, for everything else.
	// It never claims a prompt it did not cause.
	Name: "permissions.ask", Where: call.InEngine, Applies: permissions.OnAMac,
	Errors: []fail.Code{permissions.CannotAsk},
	Run: func(ctx context.Context, d Deps, in AskIn, _ call.Progress) (permissions.Read, error) {
		if why := permissions.WhyNotAsked(in.ID, false); in.ID != permissions.LocalNetwork {
			return permissions.Read{}, permissions.Refusal(permissions.CannotAsk, in.ID, why)
		}
		read, asked, overSSH, err := d.Asked(ctx, in.ID)
		if err != nil {
			return permissions.Read{}, err
		}
		if !asked {
			return permissions.Read{}, permissions.Refusal(permissions.CannotAsk, in.ID, permissions.WhyNotAsked(in.ID, overSSH))
		}
		return read, nil
	},
}

func All(d Deps) []call.Handler {
	return []call.Handler{call.Bind(List, d), call.Bind(Report, d), call.Bind(Ask, d)}
}
