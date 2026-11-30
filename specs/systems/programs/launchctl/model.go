package launchctl

import (
	"maps"
	"slices"
	"strconv"
	"strings"

	"spwn.sh/specs/systems/program"
)

// value: `launchctl`, on the Mac alone, for the jobs it holds for the machine's user: `list`, a line of titles then
// one line a job, sorted by label, its process or a dash and the status its last run exited with; and `bootout` of a
// job of the user's own domain, `gui/<number>/<label>`, which takes the job out, and of one it does not hold, the
// failure it says. A domain of another user is unproven. What it reads of a machine is the jobs it holds.
func Model() program.Model {
	return program.Model{
		Program: "launchctl",
		Claims: []program.Claim{
			{Shape: "list", Answer: list},
			{Shape: "bootout <target>", Answer: bootout},
		},
		Observe: func(state program.State) []string {
			return slices.Sorted(maps.Keys(state.Jobs))
		},
	}
}

func list(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
	var out strings.Builder
	out.WriteString("PID\tStatus\tLabel\n")
	for _, label := range slices.Sorted(maps.Keys(state.Jobs)) {
		job, process := state.Jobs[label], "-"
		if job.PID > 0 {
			process = strconv.Itoa(job.PID)
		}
		out.WriteString(process + "\t" + strconv.Itoa(job.Exit) + "\t" + label + "\n")
	}
	return program.Answer{Stdout: out.String()}, state
}

func bootout(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	label, own := strings.CutPrefix(words["target"], "gui/"+strconv.Itoa(state.UID)+"/")
	if !own || label == "" || strings.Contains(label, "/") {
		return program.Answer{Unproven: true}, state
	}
	if _, held := state.Jobs[label]; !held {
		return program.Answer{Stderr: "Boot-out failed: 3: No such process\n", Exit: 3}, state
	}
	next := state.Clone()
	delete(next.Jobs, label)
	return program.Answer{}, next
}
