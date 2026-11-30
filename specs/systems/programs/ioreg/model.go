package ioreg

import (
	"fmt"

	"spwn.sh/specs/systems/program"
)

// value: `ioreg -r -c IOBlockStorageDriver -k Statistics`, the drivers of a Mac's disks with what each counted since
// the Mac started, as far as a case has said it: one driver, whose bytes written are what the state reports written,
// every other count a constant the state does not hold. A kernel that is not a Mac's is unproven. It reads nothing of
// a machine.
func Model() program.Model {
	return program.Model{
		Program: "ioreg",
		Claims:  []program.Claim{{Shape: "-r -c IOBlockStorageDriver -k Statistics", Answer: statistics}},
	}
}

func statistics(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
	if state.Hardware.Kernel != "Darwin" {
		return program.Answer{Unproven: true}, state
	}
	return program.Answer{Stdout: "+-o IOBlockStorageDriver  <class IOBlockStorageDriver, id 0x100000a2b, registered, matched, active, busy 0 (0 ms), retain 7>\n" +
		"    {\n" +
		fmt.Sprintf(`      "Statistics" = {"Operations (Write)"=120000,"Bytes (Read)"=4294967296,"Errors (Write)"=0,"Bytes (Write)"=%d,"Operations (Read)"=90000,"Errors (Read)"=0}`, state.Hardware.Written) + "\n" +
		"    }\n"}, state
}
