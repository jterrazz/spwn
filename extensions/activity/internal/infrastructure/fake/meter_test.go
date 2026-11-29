package fake_test

import (
	"testing"

	"spwn.sh/core/extension"
	"spwn.sh/core/extension/extensiontest"
	"spwn.sh/extensions/activity/internal/application/contract"
	"spwn.sh/extensions/activity/internal/application/contract/contracttest"
	"spwn.sh/extensions/activity/internal/infrastructure/fake"
)

func TestTheFakeMeasuresAMachine(t *testing.T) {
	contracttest.Meter(t, func(_ *testing.T, busy int, silent bool) (contract.Meter, extension.Machine) {
		machine := extensiontest.NewMachine("dev", extension.Extension{Name: "probe"})
		if silent {
			return fake.Meter{}, machine
		}
		return fake.Meter{"dev": busy}, machine
	})
}
