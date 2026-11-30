package fake

import (
	"context"
	"errors"

	"spwn.sh/core/extension"
	"spwn.sh/extensions/activity/internal/domain"
)

// value: a meter held in memory: what each machine reads, by its name. A machine it does not know says nothing.
type Meter map[string]domain.Reading

func (m Meter) Read(_ context.Context, machine extension.Machine) (domain.Reading, error) {
	reading, known := m[machine.Name()]
	if !known {
		return domain.Reading{}, errors.New("the machine says nothing of its work")
	}
	return reading, nil
}
