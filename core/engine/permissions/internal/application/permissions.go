package application

import (
	"context"

	"spwn.sh/core/engine/permissions/contract"
	"spwn.sh/core/engine/permissions/internal/application/gateway"
	"spwn.sh/core/engine/permissions/internal/domain"
)

type Permissions struct {
	Told     gateway.Told
	Settings gateway.Settings
}

// invariant: a row is what the window told of a permission it reads, by its name, and nothing else: a permission no
// process can read before it asks, a word that is none of the four, a permission it said nothing of and a tell that
// failed are each not read, with the reason. Each row says the button that asks for it. Nothing is asked of macOS to
// list them.
func (p Permissions) List(ctx context.Context, _ contract.NoInput) (contract.Permissions, error) {
	told, err := p.Told.Told(ctx)
	listed := contract.Permissions{Permissions: make([]contract.Permission, len(domain.Program))}
	for i, permission := range domain.Program {
		state := domain.NotRead
		if err == nil && permission.Reader == domain.ReadByWindow {
			state = domain.Said(domain.State(told[permission.Name]))
		}
		row := contract.Permission{Name: permission.Name, Reason: permission.Reason, Required: permission.Required, Place: permission.Place, State: string(state), Ask: domain.Asks(state)}
		switch {
		case state != domain.NotRead:
		case err != nil && permission.Reader == domain.ReadByWindow:
			row.Unread = "what the window of Spwn Next told could not be read"
		default:
			row.Unread = domain.Unread(permission)
		}
		listed.Permissions[i] = row
	}
	return listed, nil
}

// invariant: asking opens the pane where the owner gives the permission, and gives nothing itself: a consent is the
// owner's act, and nothing the engine sends asks macOS a question. Only a permission read granted is refused; one not
// read, or never asked, is asked like one missing.
func (p Permissions) Ask(ctx context.Context, in contract.PermissionInput) (contract.Asked, error) {
	permission, known := domain.Named(in.Permission)
	if !known {
		return contract.Asked{}, contract.NoPermission.Of(in.Permission)
	}
	listed, _ := p.List(ctx, contract.NoInput{})
	for _, row := range listed.Permissions {
		if row.Name == permission.Name && row.State == string(domain.Granted) {
			return contract.Asked{}, contract.AlreadyGranted.Of(in.Permission)
		}
	}
	if err := p.Settings.Open(ctx, permission.Pane); err != nil {
		return contract.Asked{}, contract.NotOpened.Because(permission.Place, err)
	}
	return contract.Asked{Permission: permission.Name, Says: "System Settings is open on " + permission.Place + ": give it to Spwn Next there"}, nil
}
