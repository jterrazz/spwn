package sysctl

import (
	"fmt"

	"spwn.sh/specs/systems/program"
)

// value: the size of a page of a Mac's memory, in bytes.
const page = 16384

// value: `sysctl -n` of what a meter of a Mac reads, as far as a case has said what it holds: the count of its
// processors; its load, its three averages between braces; and its memory, one value a line: all of it in bytes, the
// size of a page, then the pages free, speculative, backed by a file and purgeable. The state's available memory is
// its free pages, every other count zero. A kernel that is not a Mac's is unproven. It reads nothing of a machine.
func Model() program.Model {
	return program.Model{
		Program: "sysctl",
		Claims: []program.Claim{
			{Shape: "-n hw.ncpu", Answer: read(func(h program.Hardware) string { return fmt.Sprintf("%d", h.Processors) })},
			{Shape: "-n vm.loadavg", Answer: read(func(h program.Hardware) string {
				return fmt.Sprintf("{ %.2f %.2f %.2f }", h.Load[0], h.Load[1], h.Load[2])
			})},
			{Shape: "-n hw.memsize hw.pagesize vm.page_free_count vm.page_speculative_count vm.page_pageable_external_count vm.page_purgeable_count", Answer: read(func(h program.Hardware) string {
				return fmt.Sprintf("%d\n%d\n%d\n0\n0\n0", h.Memory.Total, page, h.Memory.Available/page)
			})},
		},
	}
}

func read(value func(program.Hardware) string) func(program.State, map[string]string, string) (program.Answer, program.State) {
	return func(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
		if state.Hardware.Kernel != "Darwin" || state.Hardware.Processors < 1 {
			return program.Answer{Unproven: true}, state
		}
		return program.Answer{Stdout: value(state.Hardware) + "\n"}, state
	}
}
