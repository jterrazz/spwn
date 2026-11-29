package linux_test

import (
	"fmt"
	"testing"

	"spwn.sh/core/extension"
	"spwn.sh/core/extension/extensiontest"
	"spwn.sh/extensions/activity/internal/application/contract"
	"spwn.sh/extensions/activity/internal/application/contract/contracttest"
	"spwn.sh/extensions/activity/internal/infrastructure/linux"
)

func TestTheMeterOfLinuxReadsTheLoadAndTheProcessors(t *testing.T) {
	contracttest.Meter(t, func(_ *testing.T, busy int, silent bool) (contract.Meter, extension.Machine) {
		machine := extensiontest.NewMachine("dev", extension.Extension{Name: "probe"})
		if !silent {
			machine.Answer(fmt.Sprintf("%.2f 0.00 0.00 1/100 999\n", float64(busy)/50), 0, "cat", "/proc/loadavg").Answer("2\n", 0, "nproc")
		}
		return linux.Meter{}, machine
	})
}
