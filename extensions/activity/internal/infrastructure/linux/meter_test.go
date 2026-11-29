package linux_test

import (
	"fmt"
	"testing"

	"spwn.sh/core/extension"
	"spwn.sh/core/extension/extensiontest"
	"spwn.sh/extensions/activity/internal/application/ports"
	"spwn.sh/extensions/activity/internal/application/ports/portstest"
	"spwn.sh/extensions/activity/internal/infrastructure/linux"
)

func TestTheMeterOfLinuxReadsTheLoadAndTheProcessors(t *testing.T) {
	portstest.Meter(t, func(_ *testing.T, busy int, silent bool) (ports.Meter, extension.Machine) {
		machine := extensiontest.NewMachine("dev", extension.Extension{Name: "probe"})
		if !silent {
			machine.Answer(fmt.Sprintf("%.2f 0.00 0.00 1/100 999\n", float64(busy)/50), 0, "cat", "/proc/loadavg").Answer("2\n", 0, "nproc")
		}
		return linux.Meter{}, machine
	})
}
