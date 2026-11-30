package gateway

import (
	"context"

	"spwn.sh/core/extension"
	"spwn.sh/extensions/activity/internal/domain"
)

// value: what measures a machine at work, whatever its system.
type Meter interface {
	// invariant: one reading of the machine: its system, how busy it is in whole percent, its memory and its disk. A
	// machine that does not say one of them is an error that says why, never a zero.
	Read(ctx context.Context, machine extension.Machine) (domain.Reading, error)
}
