package ports

import "spwn.sh/spaces/machine/settings/internal/domain"

// value: the settings the store declares, by name.
type Shelf interface {
	Setting(name string) (declared domain.Declared, found bool, err error)
}

// value: the value each setting has on each machine.
type Values interface {
	Set(machine, name, value string) error
	Get(machine, name string) (value string, set bool, err error)
}
