package specs_test

import (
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
	mac "spwn.sh/core/machine/machine/specs/replaced"
)

type unplugged struct{}

var errUnplugged = errors.New("the host is unplugged")

func (unplugged) Machines(context.Context) ([]domain.Machine, error) { return nil, errUnplugged }
func (unplugged) Start(context.Context, string) error                { return errUnplugged }
func (unplugged) Delete(context.Context, string) error               { return errUnplugged }
func (unplugged) Stop(context.Context, string) error                 { return errUnplugged }
func (unplugged) Watch(context.Context, func()) error                { return errUnplugged }
func (unplugged) Run(context.Context, string, []string) (string, int, error) {
	return "", 0, errUnplugged
}

type outcome struct {
	call     string
	outcome  string
	calls    []call.Handler
	args     []string
	exit     failure.Exit
	answered string
	refused  string
}

const (
	hostFailed    = "machine.host-failed: the host is unplugged"
	hostFailedDev = "machine.host-failed: dev: the host is unplugged"
	noMachine     = "machine.no-machine: ghost"
	badName       = "machine.bad-name: Dev"
)

// invariant: every declared outcome of every call of the brick, once, through the command derived from its
// declaration, over one host held in memory that the outcomes change in order. The streams are exact.
func TestEveryDeclaredOutcomeOfMachines(t *testing.T) {
	host := fake.New(domain.Machine{Name: "dev", State: domain.Stopped}, domain.Machine{Name: "lab", State: domain.Running})
	host.Changes = []domain.Machine{{Name: "dev", State: domain.Stopped}}
	pages := []contract.Page{{ID: "notes", Title: "Notes", Icon: "layers", Order: 1, Pattern: "table", Call: "notes.read"}, {ID: "graph", Title: "Graph", Icon: "pulse", Order: 2, Pattern: "dashboard", Call: "graph.read", Code: "graph"}}
	onHost, offHost := machine.Over(host, pages).Calls, machine.Over(unplugged{}, pages).Calls
	world := &mac.Released{Agent: true, Listed: []mac.Listed{{Name: "dev", State: "stopped"}}}
	onReleased := machine.Replaced(world.Runner(), mac.Variable, pages).Calls
	outcomes := []outcome{
		{"machines.show", "done", onHost, []string{"machines", "show", "dev"}, 0,
			`{"name":"dev","state":"stopped","pages":[{"id":"notes","title":"Notes","icon":"layers","order":1,"pattern":"table","call":"notes.read"},{"id":"graph","title":"Graph","icon":"pulse","order":2,"pattern":"dashboard","call":"graph.read","code":"graph"}]}` + "\n", ""},
		{"machines.show", "machine.no-machine", onHost, []string{"machines", "show", "ghost"}, 2, "", noMachine},
		{"machines.show", "machine.bad-name", onHost, []string{"machines", "show", "Dev"}, 2, "", badName},
		{"machines.show", "machine.host-failed", offHost, []string{"machines", "show", "dev"}, 1, "", hostFailedDev},

		{"machines.list", "done", onHost, []string{"machines", "list"}, 0, `{"machines":[{"name":"dev","state":"stopped"},{"name":"lab","state":"running"}]}` + "\n", ""},
		{"machines.list", "machine.host-failed", offHost, []string{"machines", "list"}, 1, "", hostFailed},

		{"machines.start", "done", onHost, []string{"machines", "start", "dev"}, 0, `{"name":"dev","state":"running"}` + "\n", ""},
		{"machines.start", "machine.already-running", onHost, []string{"machines", "start", "dev"}, 2, "", "machine.already-running: dev"},
		{"machines.start", "machine.already-running, of another", onHost, []string{"machines", "start", "lab"}, 2, "", "machine.already-running: lab"},
		{"machines.start", "machine.no-machine", onHost, []string{"machines", "start", "ghost"}, 2, "", noMachine},
		{"machines.start", "machine.bad-name", onHost, []string{"machines", "start", "Dev"}, 2, "", badName},
		{"machines.start", "machine.host-failed", offHost, []string{"machines", "start", "dev"}, 1, "", hostFailedDev},
		{"machines.start", "machine.released", onReleased, []string{"machines", "start", "dev"}, 2, "", "machine.released: dev"},

		{"machines.watch", "done", onHost, []string{"machines", "watch"}, 0,
			`{"machines":[{"name":"dev","state":"running"},{"name":"lab","state":"running"}]}` + "\n" + `{"machines":[{"name":"dev","state":"stopped"},{"name":"lab","state":"running"}]}` + "\n", ""},
		{"machines.watch", "machine.host-failed", offHost, []string{"machines", "watch"}, 1, "", hostFailed},

		{"machines.delete", "confirmation.needed", onHost, []string{"machines", "delete", "lab"}, 2, "", "confirmation.needed: the machine lab, its disk and everything on it"},
		{"machines.list", "nothing was deleted without the word", onHost, []string{"machines", "list"}, 0, `{"machines":[{"name":"dev","state":"stopped"},{"name":"lab","state":"running"}]}` + "\n", ""},
		{"machines.delete", "done", onHost, []string{"machines", "delete", "lab", "--yes"}, 0, `{"name":"lab"}` + "\n", ""},
		{"machines.delete", "machine.no-machine", onHost, []string{"machines", "delete", "ghost", "--yes"}, 2, "", noMachine},
		{"machines.delete", "machine.bad-name", onHost, []string{"machines", "delete", "Dev", "--yes"}, 2, "", badName},
		{"machines.delete", "machine.host-failed", offHost, []string{"machines", "delete", "dev", "--yes"}, 1, "", hostFailedDev},
		{"machines.delete", "machine.released", onReleased, []string{"machines", "delete", "dev", "--yes"}, 2, "", "machine.released: dev"},
		{"machines.list", "the fleet at the end", onHost, []string{"machines", "list"}, 0, `{"machines":[{"name":"dev","state":"stopped"}]}` + "\n", ""},
	}
	proven := map[string]bool{}
	for _, o := range outcomes {
		exit, answered, refused := command.Program{Name: "spwn", Calls: o.calls}.Told(context.Background(), o.args)
		if exit != o.exit || answered != o.answered || refused != o.refused {
			t.Errorf("%s, %s:\n exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q", o.call, o.outcome, exit, o.exit, answered, o.answered, refused, o.refused)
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
