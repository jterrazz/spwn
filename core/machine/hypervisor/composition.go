package hypervisor

import (
	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/machine/hypervisor/contract"
	"spwn.sh/core/machine/hypervisor/internal/application"
	"spwn.sh/core/machine/hypervisor/internal/application/gateway"
	"spwn.sh/core/machine/hypervisor/internal/infrastructure/tart"
)

// value: the guests of the engine, run by `tart` through the door runner, kept in the folder of machines of the
// engine's own folder of data, `tart` looked for on the engine's PATH first.
func Tart(runner system.Runner, data, path string) (contract.Hypervisor, error) {
	technology, err := tart.New(runner, data, path)
	if err != nil {
		return nil, err
	}
	return Over(technology), nil
}

func Over(technology gateway.Technology) contract.Hypervisor {
	return &application.Hypervisor{Technology: technology}
}
