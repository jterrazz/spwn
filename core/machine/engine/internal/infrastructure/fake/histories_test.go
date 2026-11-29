package fake_test

import (
	"testing"

	"spwn.sh/core/machine/engine/internal/application/contract"
	"spwn.sh/core/machine/engine/internal/application/contract/contracttest"
	"spwn.sh/core/machine/engine/internal/infrastructure/fake"
)

func TestTheFakeKeepsHistories(t *testing.T) {
	contracttest.Histories(t, func(*testing.T) contract.Histories { return fake.Histories{} })
}
