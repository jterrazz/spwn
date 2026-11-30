package hypervisor

import (
	"context"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/machine/hypervisor/contract"
	"spwn.sh/core/machine/hypervisor/internal/application"
	"spwn.sh/core/machine/hypervisor/internal/application/gateway"
	"spwn.sh/core/machine/hypervisor/internal/infrastructure/tart"
)

// value: the guests of the engine, run through the door runner by the engine's own `tart`, kept in its own folder of
// data, read through the door of installs before it is composed and again before each run, never found by its name on
// a PATH, and kept in the folder of machines of that same folder of data.
func Tart(ctx context.Context, runner system.Runner, installs system.Installs, data string) (contract.Hypervisor, error) {
	technology, err := tart.Own(ctx, runner, installs, data)
	if err != nil {
		return nil, err
	}
	return Over(technology), nil
}

func Over(technology gateway.Technology) contract.Hypervisor {
	return &application.Hypervisor{Technology: technology}
}
