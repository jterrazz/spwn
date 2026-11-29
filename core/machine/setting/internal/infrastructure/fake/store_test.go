package fake_test

import (
	"testing"

	"spwn.sh/core/machine/setting/internal/application/contract"
	"spwn.sh/core/machine/setting/internal/application/contract/contracttest"
	"spwn.sh/core/machine/setting/internal/domain"
	"spwn.sh/core/machine/setting/internal/infrastructure/fake"
)

func TestTheFakeIsAShelfAndItsValues(t *testing.T) {
	contracttest.Contract(t, func(_ *testing.T, declared ...domain.Declared) (contract.Shelf, contract.Values) {
		store := fake.New(declared...)
		return store, store
	})
}
