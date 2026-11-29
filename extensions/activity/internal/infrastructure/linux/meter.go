package linux

import (
	"context"
	"fmt"

	"spwn.sh/core/extension"
	"spwn.sh/extensions/activity/internal/domain"
)

var (
	load       = []string{"cat", "/proc/loadavg"}
	processors = []string{"nproc"}
)

// value: the meter of a machine that runs Linux: its load and the count of its processors, each asked through the
// handle by the command its system has for it.
type Meter struct{}

func (Meter) Busy(ctx context.Context, machine extension.Machine) (int, error) {
	said := make([]string, 2)
	for i, command := range [][]string{load, processors} {
		ran, err := machine.Run(ctx, command...)
		switch {
		case err != nil:
			return 0, err
		case ran.Exit != 0:
			return 0, fmt.Errorf("`%s` answered exit %d", command[0], ran.Exit)
		}
		said[i] = ran.Output
	}
	return domain.Busy(said[0], said[1])
}
