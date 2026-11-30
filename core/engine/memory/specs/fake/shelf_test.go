package fake_test

import (
	"testing"

	"spwn.sh/core/engine/memory/specs/fake"
	"spwn.sh/core/engine/memory/specs/gatewaytest"
	"spwn.sh/core/kernel/record"
)

func TestTheShelfInMemoryKeepsTheContractOfAShelf(t *testing.T) {
	gatewaytest.Run(t, func(*testing.T) record.Shelf { return fake.New() })
}
