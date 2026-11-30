package date

import (
	"time"

	"spwn.sh/specs/systems/program"
)

// value: `date`, on both systems: `-u` in ISO 8601 to the second, the moment the machine's clock says, in UTC; and
// `+%z`, the offset of its time zone from UTC, as `+0100`, which every ground holds at UTC. A state whose clock says no
// moment is unproven. It reads nothing of a machine.
func Model() program.Model {
	return program.Model{
		Program: "date",
		Claims: []program.Claim{
			{Shape: "-u +%Y-%m-%dT%H:%M:%SZ", Answer: now},
			{Shape: "+%z", Answer: offset},
		},
	}
}

func now(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
	if state.Moment.IsZero() {
		return program.Answer{Unproven: true}, state
	}
	return program.Answer{Stdout: state.Moment.UTC().Format(time.RFC3339) + "\n"}, state
}

func offset(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
	if state.Moment.IsZero() {
		return program.Answer{Unproven: true}, state
	}
	return program.Answer{Stdout: state.Moment.Format("-0700") + "\n"}, state
}
