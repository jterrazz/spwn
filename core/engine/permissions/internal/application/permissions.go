package application

import (
	"context"

	"spwn.sh/core/engine/permissions/contract"
	"spwn.sh/core/engine/permissions/internal/domain"
	"spwn.sh/core/extension"
)

type Permissions struct{}

type reading struct {
	permission domain.Permission
	granted    bool
}

// invariant: a machine is asked which system it is, then once per permission of that system; a machine that cannot
// be asked is a failure, never a permission taken as given or as missing.
func (Permissions) read(ctx context.Context, machine extension.Machine) ([]reading, error) {
	system, err := machine.Run(ctx, "uname", "-s")
	if err != nil {
		return nil, contract.MachineFailed.Because(machine.Name(), err)
	}
	var read []reading
	for _, permission := range domain.Asked(system.Output) {
		answer, err := machine.Run(ctx, permission.Probe...)
		if err != nil {
			return nil, contract.MachineFailed.Because(machine.Name(), err)
		}
		read = append(read, reading{permission: permission, granted: domain.Granted(answer.Output)})
	}
	return read, nil
}

func (p Permissions) List(ctx context.Context, machine extension.Machine, _ contract.NoInput) (contract.Permissions, error) {
	read, err := p.read(ctx, machine)
	if err != nil {
		return contract.Permissions{}, err
	}
	listed := contract.Permissions{Machine: machine.Name(), Permissions: make([]contract.Permission, len(read))}
	for i, r := range read {
		listed.Permissions[i] = contract.Permission{Name: r.permission.Name, Reason: r.permission.Reason, Required: r.permission.Required, Granted: r.granted}
	}
	return listed, nil
}

// invariant: asking opens the place where the owner gives the permission, and gives nothing itself: a consent is
// the owner's act.
func (p Permissions) Ask(ctx context.Context, machine extension.Machine, in contract.PermissionInput) (contract.Asked, error) {
	read, err := p.read(ctx, machine)
	if err != nil {
		return contract.Asked{}, err
	}
	for _, r := range read {
		if r.permission.Name != in.Permission {
			continue
		}
		if r.granted {
			return contract.Asked{}, contract.AlreadyGranted.Of(in.Permission)
		}
		if opened, err := machine.Run(ctx, r.permission.Ask...); err != nil {
			return contract.Asked{}, contract.MachineFailed.Because(machine.Name(), err)
		} else if opened.Exit != 0 {
			return contract.Asked{}, contract.MachineFailed.Of(machine.Name())
		}
		return contract.Asked{Machine: machine.Name(), Permission: in.Permission, Says: "the settings of " + machine.Name() + " are open on " + r.permission.Place + ": give it there"}, nil
	}
	return contract.Asked{}, contract.NoPermission.Of(in.Permission)
}

// invariant: the link to what a machine needs from its owner: each required permission that is not given is one
// finding, with the command that asks for it. A machine that cannot be asked is the check's own failure.
func (p Permissions) Check(ctx context.Context, machine extension.Machine) ([]extension.Finding, error) {
	read, err := p.read(ctx, machine)
	if err != nil {
		return nil, err
	}
	var found []extension.Finding
	for _, r := range read {
		if domain.NeedsYou(r.permission, r.granted) {
			found = append(found, extension.Finding{
				Says:   "the permission " + r.permission.Name + " is not given: the program asks for it " + r.permission.Reason,
				Repair: "run `permissions ask " + machine.Name() + " " + r.permission.Name + "`, and give it in the settings it opens",
			})
		}
	}
	return found, nil
}
