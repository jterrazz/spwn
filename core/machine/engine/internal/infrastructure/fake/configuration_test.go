package fake_test

import (
	"testing"

	"spwn.sh/core/machine/engine/internal/application/contract"
	"spwn.sh/core/machine/engine/internal/application/contract/contracttest"
	"spwn.sh/core/machine/engine/internal/infrastructure/fake"
)

func TestTheFakeHoldsAConfiguration(t *testing.T) {
	contracttest.Configuration(t, func(_ *testing.T, written bool) contract.Configuration {
		held := fake.Configuration{Variables: map[string]string{"SPWN_SUITE_KEY": "value"}}
		if written {
			held.Sections = map[string]map[string]string{"engine": {"hypervisor": "stub"}}
		}
		return held
	})
}
