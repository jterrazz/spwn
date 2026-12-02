package pmset

import (
	"fmt"

	"spwn.sh/specs/systems/program"
)

// value: `pmset -g batt`, on the Mac alone: where the Mac draws its power from, and, for a Mac with a battery, the
// battery's charge on a line of its own. What it reads of a machine is its power.
func Model() program.Model {
	return program.Model{
		Program: "pmset",
		Claims:  []program.Claim{{Shape: "-g batt", Answer: battery}},
		Observe: func(state program.State) []string {
			return []string{fmt.Sprintf("battery=%t percent=%d on-battery=%t", state.Power.Battery, state.Power.Percent, state.Power.OnBattery)}
		},
	}
}

func battery(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
	power := state.Power
	if power.OnBattery && !power.Battery {
		return program.Answer{Unproven: true}, state
	}
	source, charge := "AC Power", "charged"
	if power.OnBattery {
		source, charge = "Battery Power", "discharging"
	}
	out := "Now drawing from '" + source + "'\n"
	if power.Battery {
		out += fmt.Sprintf(" -InternalBattery-0 (id=4653155)\t%d%%; %s; 0:00 remaining present: true\n", power.Percent, charge)
	}
	return program.Answer{Stdout: out}, state
}
