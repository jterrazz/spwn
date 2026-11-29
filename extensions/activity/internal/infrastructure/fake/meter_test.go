package fake_test

import (
	"testing"

	"spwn.sh/core/extension"
	"spwn.sh/core/extension/extensiontest"
	"spwn.sh/extensions/activity/internal/application/ports"
	"spwn.sh/extensions/activity/internal/application/ports/portstest"
	"spwn.sh/extensions/activity/internal/infrastructure/fake"
)

func TestTheFakeMeasuresAMachine(t *testing.T) {
	portstest.Meter(t, func(_ *testing.T, busy int, silent bool) (ports.Meter, extension.Machine) {
		machine := extensiontest.NewMachine("dev", extension.Extension{Name: "probe"})
		if silent {
			return fake.Meter{}, machine
		}
		return fake.Meter{"dev": busy}, machine
	})
}
