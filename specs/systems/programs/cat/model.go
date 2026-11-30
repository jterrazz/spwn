package cat

import (
	"fmt"

	"spwn.sh/specs/systems/program"
)

// value: `cat` of the two files of a Linux kernel a meter reads, as far as a case has said what they hold: the load,
// its three averages then the tasks that run of all of them and the last process started, which the state does not
// hold and which are written one of a hundred and 1000; and the memory, its first three lines, all of it, what is free
// and what the system could hand a program, in kibibytes. A kernel that is not Linux has no such file, which no case
// has said, so it is unproven. It reads nothing of a machine.
func Model() program.Model {
	return program.Model{
		Program: "cat",
		Claims: []program.Claim{
			{Shape: "/proc/loadavg", Answer: load},
			{Shape: "/proc/meminfo", Answer: memory},
		},
	}
}

func load(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
	h := state.Hardware
	if h.Kernel != "Linux" {
		return program.Answer{Unproven: true}, state
	}
	return program.Answer{Stdout: fmt.Sprintf("%.2f %.2f %.2f 1/100 1000\n", h.Load[0], h.Load[1], h.Load[2])}, state
}

func memory(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
	m := state.Hardware.Memory
	if state.Hardware.Kernel != "Linux" || m.Total < 1 {
		return program.Answer{Unproven: true}, state
	}
	line := func(key string, bytes int64) string { return fmt.Sprintf("%-16s%8d kB\n", key+":", bytes/1024) }
	return program.Answer{Stdout: line("MemTotal", m.Total) + line("MemFree", m.Available) + line("MemAvailable", m.Available)}, state
}
