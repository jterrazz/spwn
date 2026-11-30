package gateway

import (
	"context"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/extension"
	"spwn.sh/core/machine/setting/internal/domain"
)

// value: the door of the files of the home of the user a machine runs as, which a setting that keeps blocks is
// written through; a machine whose home has no door is an error that says why.
type Homes func(ctx context.Context, machine extension.Machine) (system.Files, error)

// value: the settings the store declares, by name.
type Shelf interface {
	Setting(name string) (declared domain.Declared, found bool, err error)
}

// value: the value each setting has on each machine: the one writer of what a setting is set to.
type Values interface {
	Set(machine, name, value string) error
	Get(machine, name string) (value string, set bool, err error)
	Unset(machine, name string) error
}
