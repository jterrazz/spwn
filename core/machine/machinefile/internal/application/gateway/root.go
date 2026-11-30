package gateway

import (
	"context"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/extension"
)

// value: the one port a run as root goes through, for the machine a plan is applied to.
type Root func(ctx context.Context, machine extension.Machine) (system.RootPort, error)
