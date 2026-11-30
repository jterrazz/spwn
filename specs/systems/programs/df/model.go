package df

import (
	"fmt"

	"spwn.sh/specs/systems/program"
)

// value: `df -Pk` of a folder a disk is mounted on, in the portable form: its head, then one line of the disk in
// kibibytes, its size, what is used, what is left and the share used rounded up, as the state reports it: `/`, the
// disk the root folder is on, and `/System/Volumes/Data`, the volume a Mac keeps its data on. A state that reports no
// such disk is unproven. It reads nothing of a machine.
func Model() program.Model {
	return program.Model{
		Program: "df",
		Claims: []program.Claim{
			{Shape: "-Pk /", Answer: mounted("/dev/root", "/", func(h program.Hardware) program.Disk { return h.Root })},
			{Shape: "-Pk /System/Volumes/Data", Answer: mounted("/dev/disk3s5", "/System/Volumes/Data", func(h program.Hardware) program.Disk { return h.Data })},
		},
	}
}

func mounted(device, on string, disk func(program.Hardware) program.Disk) func(program.State, map[string]string, string) (program.Answer, program.State) {
	return func(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
		read := disk(state.Hardware)
		if read.Size < 1 {
			return program.Answer{Unproven: true}, state
		}
		size, used := read.Size/1024, read.Used/1024
		left := size - used
		share := (used*100 + size - 1) / size
		return program.Answer{Stdout: fmt.Sprintf("Filesystem     1024-blocks      Used Available Capacity Mounted on\n%-14s %11d %9d %9d %7d%% %s\n", device, size, used, left, share, on)}, state
	}
}
