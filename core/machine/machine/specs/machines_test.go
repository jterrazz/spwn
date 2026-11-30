package specs_test

import (
	"bytes"
	"context"
	"errors"
	"testing"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/machine/machine"
	"spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machine/internal/domain"
	"spwn.sh/core/machine/machine/specs/fake"
)

type unplugged struct{}

var errUnplugged = errors.New("the host is unplugged")

func (unplugged) Machines(context.Context) ([]domain.Machine, error) { return nil, errUnplugged }
func (unplugged) Start(context.Context, string) error                { return errUnplugged }
func (unplugged) Delete(context.Context, string) error               { return errUnplugged }
func (unplugged) Watch(context.Context, func()) error                { return errUnplugged }
func (unplugged) Run(context.Context, string, []string) (string, int, error) {
	return "", 0, errUnplugged
}

type outcome struct {
	call    string
	outcome string
	calls   []call.Handler
	args    []string
	exit    failure.Exit
	stdout  string
	stderr  string
}

const (
	hostFailed = "what runs the machines on this host did not answer as expected: the host is unplugged\n  repair: check that `machines list` answers, then run it again\n"
	noMachine  = "this host has no machine of that name: ghost\n  repair: run `machines list` to read the names\n"
	badName    = "the machine's name is not 1 to 63 lowercase letters, digits and dashes, a dash never first: Dev\n  repair: name it like `dev` or `build-2`\n"
)

// invariant: every declared outcome of every call of the brick, once, through the command derived from its
// declaration, over one host held in memory that the outcomes change in order. The streams are exact.
func TestEveryDeclaredOutcomeOfMachines(t *testing.T) {
	host := fake.New(domain.Machine{Name: "dev", State: domain.Stopped}, domain.Machine{Name: "lab", State: domain.Running})
	host.Changes = []domain.Machine{{Name: "dev", State: domain.Stopped}}
	pages := []contract.Page{{ID: "notes", Title: "Notes", Icon: "layers", Order: 1, Pattern: "table", Call: "notes.read"}, {ID: "graph", Title: "Graph", Icon: "pulse", Order: 2, Pattern: "dashboard", Call: "graph.read", Code: "graph"}}
	onHost, offHost := machine.Over(host, pages).Calls, machine.Over(unplugged{}, pages).Calls
	outcomes := []outcome{
		{"machines.show", "done", onHost, []string{"machines", "show", "dev"}, 0, "name: dev\nstate: stopped\nnotes  Notes  layers  1  table  notes.read  \ngraph  Graph  pulse  2  dashboard  graph.read  graph\n", ""},
		{"machines.show", "done, as a document", onHost, []string{"machines", "show", "dev", "--json"}, 0,
			`{"data":{"name":"dev","state":"stopped","pages":[{"id":"notes","title":"Notes","icon":"layers","order":1,"pattern":"table","call":"notes.read"},{"id":"graph","title":"Graph","icon":"pulse","order":2,"pattern":"dashboard","call":"graph.read","code":"graph"}]},"citation":null}` + "\n", ""},
		{"machines.show", "machine.no-machine", onHost, []string{"machines", "show", "ghost"}, 2, "", noMachine},
		{"machines.show", "machine.bad-name", onHost, []string{"machines", "show", "Dev"}, 2, "", badName},
		{"machines.show", "machine.host-failed", offHost, []string{"machines", "show", "dev"}, 1, "",
			"what runs the machines on this host did not answer as expected: dev: the host is unplugged\n  repair: check that `machines list` answers, then run it again\n"},

		{"machines.list", "done", onHost, []string{"machines", "list"}, 0, "dev  stopped\nlab  running\n", ""},
		{"machines.list", "done, as a document", onHost, []string{"machines", "list", "--json"}, 0,
			`{"data":{"machines":[{"name":"dev","state":"stopped"},{"name":"lab","state":"running"}]},"citation":null}` + "\n", ""},
		{"machines.list", "machine.host-failed", offHost, []string{"machines", "list"}, 1, "", hostFailed},

		{"machines.start", "done", onHost, []string{"machines", "start", "dev"}, 0, "name: dev\nstate: running\n", ""},
		{"machines.start", "machine.already-running", onHost, []string{"machines", "start", "dev"}, 2, "",
			"the machine is running, and a running machine cannot be started: dev\n  repair: nothing to do: it is up, and `machines list` shows it\n"},
		{"machines.start", "machine.already-running, as a document", onHost, []string{"machines", "start", "lab", "--json"}, 2,
			`{"error":{"code":"machine.already-running","type":"refused","subject":"lab","when":"the machine is running, and a running machine cannot be started","repair":"nothing to do: it is up, and ` + "`machines list`" + ` shows it"}}` + "\n", ""},
		{"machines.start", "machine.no-machine", onHost, []string{"machines", "start", "ghost"}, 2, "", noMachine},
		{"machines.start", "machine.bad-name", onHost, []string{"machines", "start", "Dev"}, 2, "", badName},
		{"machines.start", "machine.host-failed", offHost, []string{"machines", "start", "dev"}, 1, "",
			"what runs the machines on this host did not answer as expected: dev: the host is unplugged\n  repair: check that `machines list` answers, then run it again\n"},

		{"machines.watch", "done", onHost, []string{"machines", "watch"}, 0, "dev  running\nlab  running\n\ndev  stopped\nlab  running\n", ""},
		{"machines.watch", "done, a line a document", onHost, []string{"machines", "watch", "--json"}, 0,
			`{"data":{"machines":[{"name":"dev","state":"stopped"},{"name":"lab","state":"running"}]},"citation":null}` + "\n" + `{"data":{"machines":[{"name":"dev","state":"stopped"},{"name":"lab","state":"running"}]},"citation":null}` + "\n", ""},
		{"machines.watch", "machine.host-failed", offHost, []string{"machines", "watch"}, 1, "", hostFailed},

		{"machines.delete", "confirmation.needed", onHost, []string{"machines", "delete", "lab"}, 2, "",
			"the call destroys what is named above, and nothing confirmed it: the machine lab, its disk and everything on it\n  repair: read what is lost, then run it again with --yes\n"},
		{"machines.delete", "confirmation.needed, as a document", onHost, []string{"machines", "delete", "lab", "--json"}, 2,
			`{"error":{"code":"confirmation.needed","type":"needs-confirmation","subject":"the machine lab, its disk and everything on it","when":"the call destroys what is named above, and nothing confirmed it","repair":"read what is lost, then run it again with --yes"}}` + "\n", ""},
		{"machines.list", "nothing was deleted without the word", onHost, []string{"machines", "list"}, 0, "dev  stopped\nlab  running\n", ""},
		{"machines.delete", "done", onHost, []string{"machines", "delete", "lab", "--yes"}, 0, "name: lab\n", ""},
		{"machines.delete", "machine.no-machine", onHost, []string{"machines", "delete", "ghost", "--yes"}, 2, "", noMachine},
		{"machines.delete", "machine.bad-name", onHost, []string{"machines", "delete", "Dev", "--yes"}, 2, "", badName},
		{"machines.delete", "machine.host-failed", offHost, []string{"machines", "delete", "dev", "--yes"}, 1, "",
			"what runs the machines on this host did not answer as expected: dev: the host is unplugged\n  repair: check that `machines list` answers, then run it again\n"},
		{"machines.list", "the fleet at the end", onHost, []string{"machines", "list"}, 0, "dev  stopped\n", ""},
	}
	proven := map[string]bool{}
	for _, o := range outcomes {
		var stdout, stderr bytes.Buffer
		program := command.Program{Name: "spwn", Calls: o.calls, Out: &stdout, Err: &stderr}
		exit := program.Run(context.Background(), o.args)
		if exit != o.exit || stdout.String() != o.stdout || stderr.String() != o.stderr {
			t.Errorf("%s, %s:\n exit %d, want %d\n stdout %q\n   want %q\n stderr %q\n   want %q", o.call, o.outcome, exit, o.exit, stdout.String(), o.stdout, stderr.String(), o.stderr)
		}
		proven[o.call+" "+o.outcome] = true
	}
	for _, handler := range onHost {
		meta := handler.Meta()
		if !proven[meta.Name+" done"] {
			t.Errorf("%s has no specification of its success", meta.Name)
		}
		if meta.Confirms && !proven[meta.Name+" confirmation.needed"] {
			t.Errorf("%s destroys, and no specification proves it asks first", meta.Name)
		}
		for _, mode := range meta.Errors {
			if !proven[meta.Name+" "+string(mode.Code)] {
				t.Errorf("%s declares %s and no specification proves it", meta.Name, mode.Code)
			}
		}
	}
}
