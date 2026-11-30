package specs_test

import (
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
	}), "/project", nil, nil, nil)
	down := agent.Compose(fleet(func() (machines.Fleet, error) { return machines.Fleet{}, machines.HostFailed.Of("") }), "/project", nil, nil, nil)
	outcomes := []struct {
		outcome  string
		calls    []call.Handler
		args     []string
		exit     failure.Exit
		answered string
		refused  string
	}{
		{"done", up, []string{"agents", "start", "ada", "dev"}, 0, `{"agent":"ada","machine":"dev"}` + "\n", ""},
		{"agent.machine-stopped", up, []string{"agents", "start", "ada", "lab"}, 2, "", "agent.machine-stopped: lab"},
		{"agent.no-machine", up, []string{"agents", "start", "ada", "ghost"}, 2, "", "agent.no-machine: ghost"},
		{"agent.fleet-failed", down, []string{"agents", "start", "ada", "dev"}, 1, "", "agent.fleet-failed: dev: machine.host-failed"},
	}
	proven := map[string]bool{}
	for _, o := range outcomes {
		exit, answered, refused := command.Program{Name: "spwn", Calls: o.calls}.Told(context.Background(), o.args)
		if exit != o.exit || answered != o.answered || refused != o.refused {
			t.Errorf("%s:\n exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q", o.outcome, exit, o.exit, answered, o.answered, refused, o.refused)
		}
		proven[o.outcome] = true
	}
	for _, mode := range up[0].Meta().Errors {
		if !proven[string(mode.Code)] {
			t.Errorf("agents.start declares %s and no specification proves it", mode.Code)
		}
	}
}
