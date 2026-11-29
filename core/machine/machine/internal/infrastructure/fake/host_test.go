package fake_test

import (
	"testing"

	"spwn.sh/core/machine/machine/internal/application/contract"
	"spwn.sh/core/machine/machine/internal/application/contract/contracttest"
	"spwn.sh/core/machine/machine/internal/domain"
	"spwn.sh/core/machine/machine/internal/infrastructure/fake"
)

func TestTheFakeIsAHost(t *testing.T) {
	contracttest.Host(t, func(_ *testing.T, fleet ...domain.Machine) contract.Host {
		return fake.New(fleet...).Says("up\n", 3, "sh", "-c", "echo up; exit 3")
	})
}
