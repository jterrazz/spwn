package fake_test

import (
	"testing"

	"spwn.sh/spaces/machine/machines/internal/application/ports"
	"spwn.sh/spaces/machine/machines/internal/application/ports/portstest"
	"spwn.sh/spaces/machine/machines/internal/domain"
	"spwn.sh/spaces/machine/machines/internal/infrastructure/fake"
)

func TestTheFakeIsAHost(t *testing.T) {
	portstest.Host(t, func(_ *testing.T, fleet ...domain.Machine) ports.Host { return fake.New(fleet...) })
}
