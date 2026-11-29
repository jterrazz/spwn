package fake_test

import (
	"testing"

	"spwn.sh/core/engine/engine/internal/application/gateway"
	"spwn.sh/core/engine/engine/specs/fake"
	"spwn.sh/core/engine/engine/specs/gatewaytest"
)

func TestTheFakeHoldsAConfiguration(t *testing.T) {
	gatewaytest.Configuration(t, func(_ *testing.T, written bool) gateway.Configuration {
		held := fake.Configuration{Variables: map[string]string{"SPWN_SUITE_KEY": "value"}}
		if written {
			held.Sections = map[string]map[string]string{"engine": {"hypervisor": "stub"}}
		}
		return held
	})
}
