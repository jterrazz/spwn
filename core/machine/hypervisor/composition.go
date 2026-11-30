package hypervisor

import (
	"context"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/machine/hypervisor/contract"
	"spwn.sh/core/machine/hypervisor/internal/application"
	"spwn.sh/core/machine/hypervisor/internal/application/gateway"
	"spwn.sh/core/machine/hypervisor/internal/infrastructure/tart"
)

// value: the guests of the engine, run through the door runner by the `tart` Homebrew installed, read once through
// the door of installs and never found by its name on a PATH, and kept in the folder of machines of the engine's own
// folder of data.
func Tart(ctx context.Context, runner system.Runner, installs system.Installs, data string) (contract.Hypervisor, error) {
	binary, err := tart.Installed(ctx, installs)
	if err != nil {
		return nil, err
	}
	technology, err := tart.New(runner, data, binary)
	if err != nil {
		return nil, err
	}
	return Over(technology), nil
}

func Over(technology gateway.Technology) contract.Hypervisor {
	return &application.Hypervisor{Technology: technology}
}
