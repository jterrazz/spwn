package df

import (
	"fmt"

	"spwn.sh/specs/systems/program"
)

// value: `df -Pk /`, the disk the root folder is on, in the portable form: its head, then one line of the disk in
// kibibytes, its size, what is used, what is left and the share used rounded up, as the state reports it. A state
// that reports no disk is unproven. It reads nothing of a machine.
func Model() program.Model {
	return program.Model{
		Program: "df",
		Claims:  []program.Claim{{Shape: "-Pk /", Answer: root}},
	}
}

func root(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
	disk := state.Hardware.Root
	if disk.Size < 1 {
		return program.Answer{Unproven: true}, state
	}
	size, used := disk.Size/1024, disk.Used/1024
	left := size - used
	share := (used*100 + size - 1) / size
	return program.Answer{Stdout: fmt.Sprintf("Filesystem     1024-blocks      Used Available Capacity Mounted on\n%-14s %11d %9d %9d %7d%% /\n", "/dev/root", size, used, left, share)}, state
}
