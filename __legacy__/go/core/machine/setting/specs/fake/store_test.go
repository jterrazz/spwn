package fake_test

import (
	"testing"

	"spwn.sh/core/machine/setting/internal/application/gateway"
	"spwn.sh/core/machine/setting/internal/domain"
	"spwn.sh/core/machine/setting/specs/fake"
	"spwn.sh/core/machine/setting/specs/gatewaytest"
)

func TestTheFakeIsAShelfAndItsValues(t *testing.T) {
	gatewaytest.Contract(t, func(_ *testing.T, declared ...domain.Declared) (gateway.Shelf, gateway.Values) {
		store := fake.New(declared...)
		return store, store
	})
}
