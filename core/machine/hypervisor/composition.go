package hypervisor

import (
	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/machine/hypervisor/contract"
	"spwn.sh/core/machine/hypervisor/internal/application"
	"spwn.sh/core/machine/hypervisor/internal/application/gateway"
	"spwn.sh/core/machine/hypervisor/internal/infrastructure/tart"
)

// value: the guests of the engine, run by `tart` through the door runner, kept in the engine's own folder of state.
func Tart(runner system.Runner, state string) (contract.Hypervisor, error) {
	technology, err := tart.New(runner, state)
	if err != nil {
		return nil, err
	}
	return Over(technology), nil
}

func Over(technology gateway.Technology) contract.Hypervisor {
	return &application.Hypervisor{Technology: technology}
}
