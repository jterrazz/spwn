package kernel

import (
	"context"
	"fmt"
	"strings"

	"spwn.sh/core/extension"
	"spwn.sh/extensions/activity/internal/domain"
)

// value: the meter of a machine, read from what its kernel reports, each asked through the handle by a program its
// system has. The system is told by what it is, the name `uname -s` says, never by which programs it has: a Mac that
// has `nproc` is still read as a Mac.
type Meter struct{}

// value: what each system is asked, program by program, and how each answer is read.
type programs struct {
	processors, load, memory, disk, written, received string
	memoryOf                                          func(string) (domain.Size, error)
	writtenOf, receivedOf                             func(string) (int64, error)
}

// invariant: a Mac's disk is the volume its data is on, never its root, which is the sealed volume of the system and
// holds no file the owner writes.
var asked = map[domain.System]programs{
	domain.Linux: {
		processors: "nproc", load: "cat /proc/loadavg", memory: "cat /proc/meminfo", disk: "df -Pk /",
		written: "cat /proc/diskstats", received: "cat /proc/net/dev",
		memoryOf: domain.Meminfo, writtenOf: domain.Diskstats, receivedOf: domain.NetDev,
	},
	domain.MacOS: {
		processors: "sysctl -n hw.ncpu", load: "sysctl -n vm.loadavg", memory: "sysctl -n " + strings.Join(domain.MacMemory, " "), disk: "df -Pk /System/Volumes/Data",
		written: "ioreg -r -c IOBlockStorageDriver -k Statistics", received: "netstat -ib",
		memoryOf: domain.Paged, writtenOf: domain.Ioreg, receivedOf: domain.Netstat,
	},
}

// invariant: a reading is whole or it is none: the kernel, the processors, the load, the memory, the disk, what the
// disks wrote and what the network received, each read, and the first that is not is the reason.
func (Meter) Read(ctx context.Context, machine extension.Machine) (domain.Reading, error) {
	ask := func(command string, read func(string) error) error {
		said, err := run(ctx, machine, command)
		if err != nil {
			return err
		}
		return read(said)
	}
	var system domain.System
	if err := ask("uname -s", func(said string) (err error) { system, err = domain.Kernel(said); return err }); err != nil {
		return domain.Reading{}, err
	}
	p := asked[system]
	reading := domain.Reading{System: system}
	var processors int
	var load float64
	for _, step := range []struct {
		command string
		read    func(string) error
	}{
		{p.processors, func(said string) (err error) { processors, err = domain.Processors(said); return err }},
		{p.load, func(said string) (err error) { load, err = domain.Load(said); return err }},
		{p.memory, func(said string) (err error) { reading.Memory, err = p.memoryOf(said); return err }},
		{p.disk, func(said string) (err error) { reading.Disk, err = domain.Disk(said); return err }},
		{p.written, func(said string) (err error) { reading.Written, err = p.writtenOf(said); return err }},
		{p.received, func(said string) (err error) { reading.Received, err = p.receivedOf(said); return err }},
	} {
		if err := ask(step.command, step.read); err != nil {
			return domain.Reading{}, err
		}
	}
	reading.Busy = domain.Busy(load, processors)
	return reading, nil
}

// invariant: a program that does not answer, or answers a status other than zero, is an error that names it.
func run(ctx context.Context, machine extension.Machine, command string) (string, error) {
	ran, err := machine.Run(ctx, strings.Fields(command)...)
	switch {
	case err != nil:
		return "", fmt.Errorf("`%s` did not answer: %w", command, err)
	case ran.Exit != 0:
		return "", fmt.Errorf("`%s` answered exit %d", command, ran.Exit)
	}
	return ran.Output, nil
}
