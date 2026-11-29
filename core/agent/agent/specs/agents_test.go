package specs_test

import (
	"bytes"
	"context"
	"testing"

	"spwn.sh/core/call"
	"spwn.sh/core/command"
	"spwn.sh/core/failure"
	"spwn.sh/spaces/agent/agents"
	machines "spwn.sh/spaces/machine/machines/contract"
)

// value: the Machine space, stood in for by the contract of `machines` alone.
func fleet(answer func() (machines.Fleet, error)) *call.Router {
	peers := &call.Router{}
	peers.List(call.Bind(machines.List, func(context.Context, machines.FleetInput) (machines.Fleet, error) { return answer() }))
	return peers
}

// invariant: every declared outcome of the one call of the brick, once, through the command derived from its
// declaration. The streams are exact.
func TestEveryDeclaredOutcomeOfAgents(t *testing.T) {
	up := agents.Compose(fleet(func() (machines.Fleet, error) {
		return machines.Fleet{Machines: []machines.Machine{{Name: "dev", State: "running"}, {Name: "lab", State: "stopped"}}}, nil
	}))
	down := agents.Compose(fleet(func() (machines.Fleet, error) { return machines.Fleet{}, machines.HostFailed.Of("") }))
	outcomes := []struct {
		outcome string
		calls   []call.Handler
		args    []string
		exit    failure.Exit
		stdout  string
		stderr  string
	}{
		{"done", up, []string{"agents", "place", "ada", "dev"}, 0, "agent: ada\nmachine: dev\n", ""},
		{"done, as a document", up, []string{"agents", "place", "ada", "dev", "--json"}, 0, `{"agent":"ada","machine":"dev"}` + "\n", ""},
		{"agents.machine-stopped", up, []string{"agents", "place", "ada", "lab"}, 2, "",
			"error: agents.machine-stopped: lab\n  the machine is not running, and an agent works only on a running machine\n  repair: start it with `machines start <machine>`, then place the agent again\n"},
		{"agents.no-machine", up, []string{"agents", "place", "ada", "ghost"}, 2, "",
			"error: agents.no-machine: ghost\n  this host has no machine of that name\n  repair: run `machines list` to read the names\n"},
		{"agents.fleet-failed", down, []string{"agents", "place", "ada", "dev"}, 1, "",
			"error: agents.fleet-failed: dev: machines.host-failed\n  the fleet could not be read, so the machine could not be checked\n  repair: check that `machines list` answers, then run it again\n"},
	}
	proven := map[string]bool{}
	for _, o := range outcomes {
		var stdout, stderr bytes.Buffer
		program := command.Program{Name: "spwn-next", Calls: o.calls, Out: &stdout, Err: &stderr}
		exit := program.Run(context.Background(), o.args)
		if exit != o.exit || stdout.String() != o.stdout || stderr.String() != o.stderr {
			t.Errorf("%s:\n exit %d, want %d\n stdout %q\n   want %q\n stderr %q\n   want %q", o.outcome, exit, o.exit, stdout.String(), o.stdout, stderr.String(), o.stderr)
		}
		proven[o.outcome] = true
	}
	for _, mode := range up[0].Meta().Errors {
		if !proven[string(mode.Code)] {
			t.Errorf("agents.place declares %s and no specification proves it", mode.Code)
		}
	}
}
