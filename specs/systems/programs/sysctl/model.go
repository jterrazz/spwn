package sysctl

import (
	"fmt"

	"spwn.sh/specs/systems/program"
)

// value: `sysctl -n` of the three names a meter of a Mac reads, as far as a case has said what they hold: the count of
// its processors, its memory in bytes, and its load, its three averages between braces. A kernel that is not a Mac's
// is unproven. It reads nothing of a machine.
func Model() program.Model {
	return program.Model{
		Program: "sysctl",
		Claims: []program.Claim{
			{Shape: "-n hw.ncpu", Answer: read(func(h program.Hardware) string { return fmt.Sprintf("%d", h.Processors) })},
			{Shape: "-n hw.memsize", Answer: read(func(h program.Hardware) string { return fmt.Sprintf("%d", h.Memory.Total) })},
			{Shape: "-n vm.loadavg", Answer: read(func(h program.Hardware) string {
				return fmt.Sprintf("{ %.2f %.2f %.2f }", h.Load[0], h.Load[1], h.Load[2])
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
