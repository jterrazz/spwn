package fake

import (
	"context"
	"errors"

	"spwn.sh/core/extension"
)

// value: a meter held in memory: how busy each machine is, by its name. A machine it does not know does not say it.
type Meter map[string]int

func (m Meter) Busy(_ context.Context, machine extension.Machine) (int, error) {
	busy, known := m[machine.Name()]
	if !known {
		return 0, errors.New("the machine does not say how busy it is")
	}
	return busy, nil
}
