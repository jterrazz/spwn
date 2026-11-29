package fake_test

import (
	"testing"

	"spwn.sh/core/machine/engine/internal/application/ports"
	"spwn.sh/core/machine/engine/internal/application/ports/portstest"
	"spwn.sh/core/machine/engine/internal/infrastructure/fake"
)

func TestTheFakeKeepsHistories(t *testing.T) {
	portstest.Histories(t, func(*testing.T) ports.Histories { return fake.Histories{} })
}
