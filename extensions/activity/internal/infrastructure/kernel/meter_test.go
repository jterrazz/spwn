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
// memory, the disk its data is on, and what it wrote and received.
func reporting(reading domain.Reading) systems.System {
	system := systems.Ubuntu()
	disk := program.Disk{Size: reading.Disk.Total, Used: reading.Disk.Used}
	if reading.System == domain.MacOS {
		system = systems.MacOS()
		system.Ground.Hardware.Data = disk
	} else {
		system.Ground.Hardware.Root = disk
	}
	system.Ground.Hardware.Processors = 4
	system.Ground.Hardware.Load = [3]float64{float64(reading.Busy) * 4 / 100, 0, 0}
	system.Ground.Hardware.Memory = program.Memory{Total: reading.Memory.Total, Available: reading.Memory.Total - reading.Memory.Used}
	system.Ground.Hardware.Written, system.Ground.Hardware.Received = reading.Written, reading.Received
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

// invariant: each system is asked by its own programs alone, told by the name of its kernel: a Linux machine is never
// asked what only a Mac answers, and a Mac that has `nproc` on its path is still asked as a Mac.
func TestEachSystemIsAskedByItsOwnPrograms(t *testing.T) {
	mac := "uname -s, sysctl -n hw.ncpu, sysctl -n vm.loadavg, sysctl -n hw.memsize hw.pagesize vm.page_free_count vm.page_speculative_count vm.page_pageable_external_count vm.page_purgeable_count, df -Pk /System/Volumes/Data, ioreg -r -c IOBlockStorageDriver -k Statistics, netstat -ib"
	withNproc := systems.MacOS()
	withNproc.Capabilities = append(withNproc.Capabilities, "nproc")
	for _, c := range []struct {
		named  string
		system systems.System
		ran    string
	}{
		{"ubuntu", systems.Ubuntu(), "uname -s, nproc, cat /proc/loadavg, cat /proc/meminfo, df -Pk /, cat /proc/diskstats, cat /proc/net/dev"},
		{"a mac", systems.MacOS(), mac},
		{"a mac with nproc on its path", withNproc, mac},
	} {
		machine := extensiontest.NewMachine("dev", extension.Extension{Name: "probe"}).On(c.system)
		reading, err := (kernel.Meter{}).Read(context.Background(), machine)
		if err != nil {
			t.Errorf("%s: %v", c.named, err)
		}
		if ran := strings.Join(machine.Ran, ", "); ran != c.ran {
			t.Errorf("%s ran %q, want %q", c.named, ran, c.ran)
		}
		if want := domain.Kernels[c.system.Ground.Hardware.Kernel]; reading.System != want {
			t.Errorf("%s is read as %q, want %q", c.named, reading.System, want)
		}
	}
}

// invariant: a Mac's disk is the volume its data is on: what its root says is not read.
func TestTheDiskOfAMacIsTheVolumeItsDataIsOn(t *testing.T) {
	system := systems.MacOS()
	system.Ground.Hardware.Root = program.Disk{Size: 500 << 30, Used: 12 << 30}
	system.Ground.Hardware.Data = program.Disk{Size: 500 << 30, Used: 300 << 30}
	machine := extensiontest.NewMachine("dev", extension.Extension{Name: "probe"}).On(system)
	reading, err := (kernel.Meter{}).Read(context.Background(), machine)
	if err != nil || reading.Disk != (domain.Size{Used: 300 << 30, Total: 500 << 30}) {
		t.Errorf("got %+v, %v", reading.Disk, err)
	}
}

// invariant: a machine that does not say its kernel is not read, for that reason, and is asked nothing more.
func TestAMachineThatDoesNotSayItsKernelIsNotRead(t *testing.T) {
	machine := extensiontest.NewMachine("dev", extension.Extension{Name: "probe"})
	_, err := (kernel.Meter{}).Read(context.Background(), machine)
	if err == nil || err.Error() != "`uname -s` answered exit 127" || len(machine.Ran) > 1 {
		t.Errorf("got %v, after %v", err, machine.Ran)
	}
}
