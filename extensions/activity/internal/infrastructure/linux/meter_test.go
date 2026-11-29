package linux_test

import (
	"fmt"
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/core/extension"
	"spwn.sh/extensions/activity/internal/application/gateway"
	"spwn.sh/extensions/activity/internal/infrastructure/linux"
	"spwn.sh/extensions/activity/specs/gatewaytest"
)

func TestTheMeterOfLinuxReadsTheLoadAndTheProcessors(t *testing.T) {
	gatewaytest.Meter(t, func(_ *testing.T, busy int, silent bool) (gateway.Meter, extension.Machine) {
		machine := extensiontest.NewMachine("dev", extension.Extension{Name: "probe"})
		if !silent {
			machine.Answer(fmt.Sprintf("%.2f 0.00 0.00 1/100 999\n", float64(busy)/50), 0, "cat", "/proc/loadavg").Answer("2\n", 0, "nproc")
		}
		return linux.Meter{}, machine
	})
}
