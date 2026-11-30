package kernel_test

import (
	"context"
	"strings"
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/core/extension"
	"spwn.sh/extensions/activity/internal/application/gateway"
	"spwn.sh/extensions/activity/internal/domain"
	"spwn.sh/extensions/activity/internal/infrastructure/kernel"
	"spwn.sh/extensions/activity/specs/gatewaytest"
	"spwn.sh/specs/systems"
	"spwn.sh/specs/systems/program"
)

// value: the system whose kernel reports the reading: four processors under the load that keeps them that busy, the
// memory and the disk it says.
func reporting(reading domain.Reading) systems.System {
	system := systems.Ubuntu()
	if reading.System == domain.MacOS {
		system = systems.MacOS()
	}
	system.Ground.Hardware.Processors = 4
	system.Ground.Hardware.Load = [3]float64{float64(reading.Busy) * 4 / 100, 0, 0}
	system.Ground.Hardware.Memory = program.Memory{Total: reading.Memory.Total, Available: reading.Memory.Total - reading.Memory.Used}
	system.Ground.Hardware.Root = program.Disk{Size: reading.Disk.Total, Used: reading.Disk.Used}
	return system
}

func TestTheMeterReadsWhatTheKernelOfEachSystemReports(t *testing.T) {
	gatewaytest.Meter(t, func(_ *testing.T, reading domain.Reading, silent bool) (gateway.Meter, extension.Machine) {
		machine := extensiontest.NewMachine("dev", extension.Extension{Name: "probe"}).On(reporting(reading))
		if silent {
			machine.Unplug()
		}
		return kernel.Meter{}, machine
	})
}

// invariant: each system is asked by its own programs alone: a Mac is told by the count of processors `nproc` does not
// give, and a Linux machine is never asked what only a Mac answers.
func TestEachSystemIsAskedByItsOwnPrograms(t *testing.T) {
	for _, c := range []struct {
		system systems.System
		ran    string
	}{
		{systems.Ubuntu(), "nproc, cat /proc/loadavg, cat /proc/meminfo, df -Pk /"},
		{systems.MacOS(), "nproc, sysctl -n hw.ncpu, sysctl -n vm.loadavg, sysctl -n hw.memsize hw.pagesize vm.page_free_count vm.page_speculative_count vm.page_pageable_external_count vm.page_purgeable_count, df -Pk /"},
	} {
		machine := extensiontest.NewMachine("dev", extension.Extension{Name: "probe"}).On(c.system)
		if _, err := (kernel.Meter{}).Read(context.Background(), machine); err != nil {
			t.Errorf("%s: %v", c.system.Name, err)
		}
		if ran := strings.Join(machine.Ran, ", "); ran != c.ran {
			t.Errorf("%s ran %q, want %q", c.system.Name, ran, c.ran)
		}
	}
}

// invariant: a machine that has neither count of processors is not read, for the reason of the first it was asked.
func TestAMachineWithNoCountOfProcessorsIsNotRead(t *testing.T) {
	machine := extensiontest.NewMachine("dev", extension.Extension{Name: "probe"})
	_, err := (kernel.Meter{}).Read(context.Background(), machine)
	if err == nil || err.Error() != "`nproc` answered exit 127" {
		t.Errorf("got %v", err)
	}
}
