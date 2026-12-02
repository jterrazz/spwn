package peers

import (
	"context"

	"spwn.sh/core/engine/findings/internal/application/gateway"
	permissions "spwn.sh/core/engine/permissions/contract"
	"spwn.sh/core/kernel/call"
)

// invariant: this Mac is asked through the permissions brick's contract alone, on the program's own list of calls.
type Mac struct {
	Peers *call.Router
}

func (m Mac) Permissions(ctx context.Context) ([]gateway.Permission, error) {
	listed, err := call.Ask(ctx, m.Peers, permissions.List, permissions.NoInput{})
	if err != nil {
		return nil, err
	}
	read := make([]gateway.Permission, len(listed.Permissions))
	for i, one := range listed.Permissions {
		read[i] = gateway.Permission{Name: one.Name, Reason: one.Reason, Place: one.Place, State: one.State, Required: one.Required}
	}
	return read, nil
}

func (m Mac) Ask(ctx context.Context, permission string) (string, error) {
	asked, err := call.Ask(ctx, m.Peers, permissions.Ask, permissions.PermissionInput{Permission: permission})
	return asked.Says, err
}
