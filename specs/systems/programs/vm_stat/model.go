package vmstat

import (
	"fmt"
	"strings"

	"spwn.sh/specs/systems/program"
)

// value: the size of a page of a Mac on Apple silicon, in bytes.
const page = 16384

// value: `vm_stat`, the pages of a Mac's memory, as far as a case has said what it prints: its line of the page size,
// then one line a count, in the order the program writes them. The free pages are what the system could hand a
// program, the wired, purgeable and compressor's pages are the state's, and the anonymous pages, also the active ones,
// are the rest of what is used, so that the anonymous pages less the purgeable, with the wired and the compressor's,
// are the memory used. Every count the state does not hold is zero. A kernel that is not a Mac's is unproven. It reads
// nothing of a machine.
func Model() program.Model {
	return program.Model{
		Program: "vm_stat",
		Claims:  []program.Claim{{Shape: "", Answer: pages}},
	}
}

func pages(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
	m := state.Hardware.Memory
	if state.Hardware.Kernel != "Darwin" || m.Total < 1 {
		return program.Answer{Unproven: true}, state
	}
	anonymous := (m.Total - m.Available - m.Wired - m.Compressed + m.Purgeable) / page
	compressor := m.Compressed / page
	counts := []struct {
		label string
		value int64
	}{
		{"Pages free:", m.Available / page},
		{"Pages active:", anonymous},
		{"Pages inactive:", 0},
		{"Pages speculative:", 0},
		{"Pages throttled:", 0},
		{"Pages wired down:", m.Wired / page},
		{"Pages purgeable:", m.Purgeable / page},
		{`"Translation faults":`, 0},
		{"Pages copy-on-write:", 0},
		{"Pages zero filled:", 0},
		{"Pages reactivated:", 0},
		{"Pages purged:", 0},
		{"File-backed pages:", 0},
		{"Anonymous pages:", anonymous},
		{"Pages stored in compressor:", compressor},
		{"Pages occupied by compressor:", compressor},
		{"Decompressions:", 0},
		{"Compressions:", 0},
		{"Pageins:", 0},
		{"Pageouts:", 0},
		{"Swapins:", 0},
		{"Swapouts:", 0},
	}
	var printed strings.Builder
	fmt.Fprintf(&printed, "Mach Virtual Memory Statistics: (page size of %d bytes)\n", page)
	for _, count := range counts {
		fmt.Fprintf(&printed, "%-30s%16d.\n", count.label, count.value)
	}
	return program.Answer{Stdout: printed.String()}, state
}
