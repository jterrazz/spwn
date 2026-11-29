package specs_test

import (
	"bytes"
	"context"
	"testing"

	"spwn.sh/core/agent/agent"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/failure"
	machines "spwn.sh/core/machine/machine/contract"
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
	up := agent.Compose(fleet(func() (machines.Fleet, error) {
		return machines.Fleet{Machines: []machines.Machine{{Name: "dev", State: "running"}, {Name: "lab", State: "stopped"}}}, nil
	}))
	down := agent.Compose(fleet(func() (machines.Fleet, error) { return machines.Fleet{}, machines.HostFailed.Of("") }))
	outcomes := []struct {
		outcome string
		calls   []call.Handler
		args    []string
		exit    failure.Exit
		stdout  string
		stderr  string
	}{
		{"done", up, []string{"agents", "start", "ada", "dev"}, 0, "agent: ada\nmachine: dev\n", ""},
		{"done, as a document", up, []string{"agents", "start", "ada", "dev", "--json"}, 0, `{"agent":"ada","machine":"dev"}` + "\n", ""},
		{"agent.machine-stopped", up, []string{"agents", "start", "ada", "lab"}, 2, "",
			"error: agent.machine-stopped: lab\n  the machine is not running, and an agent works only on a running machine\n  repair: start it with `machines start <machine>`, then place the agent again\n"},
		{"agent.no-machine", up, []string{"agents", "start", "ada", "ghost"}, 2, "",
			"error: agent.no-machine: ghost\n  this host has no machine of that name\n  repair: run `machines list` to read the names\n"},
		{"agent.fleet-failed", down, []string{"agents", "start", "ada", "dev"}, 1, "",
			"error: agent.fleet-failed: dev: machine.host-failed\n  the fleet could not be read, so the machine could not be checked\n  repair: check that `machines list` answers, then run it again\n"},
	}
	proven := map[string]bool{}
	for _, o := range outcomes {
		var stdout, stderr bytes.Buffer
		program := command.Program{Name: "spwn", Calls: o.calls, Out: &stdout, Err: &stderr}
		exit := program.Run(context.Background(), o.args)
		if exit != o.exit || stdout.String() != o.stdout || stderr.String() != o.stderr {
			t.Errorf("%s:\n exit %d, want %d\n stdout %q\n   want %q\n stderr %q\n   want %q", o.outcome, exit, o.exit, stdout.String(), o.stdout, stderr.String(), o.stderr)
		}
		proven[o.outcome] = true
	}
	for _, mode := range up[0].Meta().Errors {
		if !proven[string(mode.Code)] {
			t.Errorf("agents.start declares %s and no specification proves it", mode.Code)
		}
	}
}
