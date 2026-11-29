package fake_test

import (
	"testing"

	"spwn.sh/core/engine/engine/internal/application/gateway"
	"spwn.sh/core/engine/engine/specs/fake"
	"spwn.sh/core/engine/engine/specs/gatewaytest"
)

func TestTheFakeKeepsHistories(t *testing.T) {
	gatewaytest.Histories(t, func(*testing.T) gateway.Histories { return fake.Histories{} })
}
