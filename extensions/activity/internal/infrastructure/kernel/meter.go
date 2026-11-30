package kernel

import (
	"context"
	"fmt"
	"strings"

	"spwn.sh/core/extension"
	"spwn.sh/extensions/activity/internal/domain"
)

// value: the meter of a machine, read from what its kernel reports, each asked through the handle by a program its
// system has. The count of its processors tells the system: `nproc` on Linux, `sysctl -n hw.ncpu` on a Mac.
type Meter struct{}

func (Meter) Read(ctx context.Context, machine extension.Machine) (domain.Reading, error) {
	said, linux := run(ctx, machine, "nproc")
	if linux == nil {
		return read(ctx, machine, domain.Linux, said, "cat /proc/loadavg", func(ask func(string) (string, error)) (domain.Size, error) {
			meminfo, err := ask("cat /proc/meminfo")
			if err != nil {
				return domain.Size{}, err
			}
			return domain.Meminfo(meminfo)
		})
	}
	said, mac := run(ctx, machine, "sysctl -n hw.ncpu")
	if mac != nil {
		return domain.Reading{}, linux
	}
	return read(ctx, machine, domain.MacOS, said, "sysctl -n vm.loadavg", func(ask func(string) (string, error)) (domain.Size, error) {
		pages, err := ask("vm_stat")
		if err != nil {
			return domain.Size{}, err
		}
		memsize, err := ask("sysctl -n hw.memsize")
		if err != nil {
			return domain.Size{}, err
		}
		return domain.Pages(pages, memsize)
	})
}

// invariant: a reading is whole or it is none: the processors, the load, the memory and the disk, each read, and the
// first that is not is the reason.
func read(ctx context.Context, machine extension.Machine, system domain.System, processors, load string, memory func(func(string) (string, error)) (domain.Size, error)) (domain.Reading, error) {
	ask := func(command string) (string, error) { return run(ctx, machine, command) }
	count, err := domain.Processors(processors)
	if err != nil {
		return domain.Reading{}, err
	}
	said, err := ask(load)
	if err != nil {
		return domain.Reading{}, err
	}
	average, err := domain.Load(said)
	if err != nil {
		return domain.Reading{}, err
	}
	used, err := memory(ask)
	if err != nil {
		return domain.Reading{}, err
	}
	said, err = ask("df -Pk /")
	if err != nil {
		return domain.Reading{}, err
	}
	disk, err := domain.Disk(said)
	if err != nil {
		return domain.Reading{}, err
	}
	return domain.Reading{System: system, Busy: domain.Busy(average, count), Memory: used, Disk: disk}, nil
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
