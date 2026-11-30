package hypervisor

import (
	"context"
	"errors"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/machine/hypervisor/contract"
	"spwn.sh/core/machine/hypervisor/internal/application"
	"spwn.sh/core/machine/hypervisor/internal/application/gateway"
	"spwn.sh/core/machine/hypervisor/internal/infrastructure/tart"
)

// value: the guests of the engine, run through the door runner by the engine's own `tart`, kept in its own folder of
// data, read through the door of installs before it is composed and again before each run, never found by its name on
// a PATH, and kept in the folder of machines of that same folder of data, which files opens.
// invariant: where nothing stands at the place of its own `tart`, the engine places the release this build pins, then
// reads it as it reads one it finds; anything else at that place is refused and never replaced.
func Tart(ctx context.Context, runner system.Runner, installs system.Installs, files system.Files, data string) (contract.Hypervisor, error) {
	technology, err := tart.Own(ctx, runner, installs, files, data)
	var said *failure.Error
	if errors.As(err, &said) && said.Mode.Code == contract.TartMissing.Code {
		if err := tart.Install(ctx, runner, files, tart.Pinned); err != nil {
			return nil, err
		}
		technology, err = tart.Own(ctx, runner, installs, files, data)
	}
	if err != nil {
		return nil, err
	}
	return Over(technology), nil
}

func Over(technology gateway.Technology) contract.Hypervisor {
	return &application.Hypervisor{Technology: technology}
}
