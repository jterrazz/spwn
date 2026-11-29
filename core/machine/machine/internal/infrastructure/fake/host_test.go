package fake_test

import (
	"testing"

	"spwn.sh/core/machine/machine/internal/application/ports"
	"spwn.sh/core/machine/machine/internal/application/ports/portstest"
	"spwn.sh/core/machine/machine/internal/domain"
	"spwn.sh/core/machine/machine/internal/infrastructure/fake"
)

func TestTheFakeIsAHost(t *testing.T) {
	portstest.Host(t, func(_ *testing.T, fleet ...domain.Machine) ports.Host {
		return fake.New(fleet...).Says("up\n", 3, "sh", "-c", "echo up; exit 3")
	})
}
