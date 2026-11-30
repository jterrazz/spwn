package cat

import (
	"fmt"

	"spwn.sh/specs/systems/program"
)

// value: `cat` of the four files of a Linux kernel a meter reads, as far as a case has said what they hold: the load,
// its three averages then the tasks that run of all of them and the last process started, which the state does not
// hold and which are written one of a hundred and 1000; the memory, its first three lines, all of it, what is free
// and what the system could hand a program, in kibibytes; the disks, a loop device that wrote nothing, then one disk
// and its one partition, each having written in sectors of 512 bytes what the state reports written; and the network,
// its two lines of head, the loopback, then one interface whose bytes received are what the state reports. Every
// other count is a constant the state does not hold. A kernel that is not Linux has no such file, which no case has
// said, so it is unproven. It reads nothing of a machine.
func Model() program.Model {
	return program.Model{
		Program: "cat",
		Claims: []program.Claim{
			{Shape: "/proc/loadavg", Answer: load},
			{Shape: "/proc/meminfo", Answer: memory},
			{Shape: "/proc/diskstats", Answer: disks},
			{Shape: "/proc/net/dev", Answer: network},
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

func disks(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
	if state.Hardware.Kernel != "Linux" {
		return program.Answer{Unproven: true}, state
	}
	sectors := state.Hardware.Written / 512
	return program.Answer{Stdout: "   7       0 loop0 52 0 2170 21 0 0 0 0 0 40 21 0 0 0 0 0 0\n" +
		fmt.Sprintf("   8       0 vda 9000 3000 800000 4000 7000 5000 %d 9000 0 12000 13000 0 0 0 0 0 0\n", sectors) +
		fmt.Sprintf("   8       1 vda1 8800 3000 790000 3900 7000 5000 %d 8900 0 11900 12800 0 0 0 0 0 0\n", sectors)}, state
}

func network(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
	if state.Hardware.Kernel != "Linux" {
		return program.Answer{Unproven: true}, state
	}
	return program.Answer{Stdout: "Inter-|   Receive                                                |  Transmit\n" +
		" face |bytes    packets errs drop fifo frame compressed multicast|bytes    packets errs drop fifo colls carrier compressed\n" +
		"    lo:   51200     400    0    0    0     0          0         0    51200     400    0    0    0     0       0          0\n" +
		fmt.Sprintf("  eth0:%d  500000    0    0    0     0          0         0 20971520  200000    0    0    0     0       0          0\n", state.Hardware.Received)}, state
}
