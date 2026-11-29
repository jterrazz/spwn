package fake_test

import (
	"testing"

	"spwn.sh/core/machine/setting/internal/application/ports"
	"spwn.sh/core/machine/setting/internal/application/ports/portstest"
	"spwn.sh/core/machine/setting/internal/domain"
	"spwn.sh/core/machine/setting/internal/infrastructure/fake"
)

func TestTheFakeIsAShelfAndItsValues(t *testing.T) {
	portstest.Ports(t, func(_ *testing.T, declared ...domain.Declared) (ports.Shelf, ports.Values) {
		store := fake.New(declared...)
		return store, store
	})
}
