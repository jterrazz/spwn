package fake_test

import (
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/core/extension"
	"spwn.sh/extensions/activity/internal/application/gateway"
	"spwn.sh/extensions/activity/internal/domain"
	"spwn.sh/extensions/activity/specs/fake"
	"spwn.sh/extensions/activity/specs/gatewaytest"
)

func TestTheFakeMeasuresAMachine(t *testing.T) {
	gatewaytest.Meter(t, func(_ *testing.T, reading domain.Reading, silent bool) (gateway.Meter, extension.Machine) {
		machine := extensiontest.NewMachine("dev", extension.Extension{Name: "probe"})
		if silent {
			return fake.Meter{}, machine
		}
		return fake.Meter{"dev": reading}, machine
	})
}
