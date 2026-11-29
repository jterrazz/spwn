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
	"spwn.sh/core/machine/machine/internal/infrastructure/fake"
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
	hostFailed = "error: machine.host-failed: the host is unplugged\n  what runs the machines on this host did not answer as expected\n  repair: check that `machine list` answers, then run it again\n"
	noMachine  = "error: machine.no-machine: ghost\n  this host has no machine of that name\n  repair: run `machine list` to read the names\n"
	badName    = "error: machine.bad-name: Dev\n  the machine's name is not 1 to 63 lowercase letters, digits and dashes, a dash never first\n  repair: name it like `dev` or `build-2`\n"
)

// invariant: every declared outcome of every call of the brick, once, through the command derived from its
// declaration, over one host held in memory that the outcomes change in order. The streams are exact.
func TestEveryDeclaredOutcomeOfMachines(t *testing.T) {
	host := fake.New(domain.Machine{Name: "dev", State: domain.Stopped}, domain.Machine{Name: "lab", State: domain.Running})
	host.Changes = []domain.Machine{{Name: "dev", State: domain.Stopped}}
	tabs := []contract.Tab{{ID: "notes", Title: "Notes", Display: "notes", Call: "notes.read"}}
	onHost, offHost := machine.Over(host, tabs).Calls, machine.Over(unplugged{}, tabs).Calls
	outcomes := []outcome{
		{"machine.read", "done", onHost, []string{"machine", "read", "dev"}, 0, "name: dev\nstate: stopped\nnotes  Notes  notes  notes.read\n", ""},
		{"machine.read", "done, as a document", onHost, []string{"machine", "read", "dev", "--json"}, 0,
			`{"name":"dev","state":"stopped","tabs":[{"id":"notes","title":"Notes","display":"notes","call":"notes.read"}]}` + "\n", ""},
		{"machine.read", "machine.no-machine", onHost, []string{"machine", "read", "ghost"}, 2, "", noMachine},
		{"machine.read", "machine.bad-name", onHost, []string{"machine", "read", "Dev"}, 2, "", badName},
		{"machine.read", "machine.host-failed", offHost, []string{"machine", "read", "dev"}, 1, "",
			"error: machine.host-failed: dev: the host is unplugged\n  what runs the machines on this host did not answer as expected\n  repair: check that `machine list` answers, then run it again\n"},

		{"machine.list", "done", onHost, []string{"machine", "list"}, 0, "dev  stopped\nlab  running\n", ""},
		{"machine.list", "done, as a document", onHost, []string{"machine", "list", "--json"}, 0,
			`{"machines":[{"name":"dev","state":"stopped"},{"name":"lab","state":"running"}]}` + "\n", ""},
		{"machine.list", "machine.host-failed", offHost, []string{"machine", "list"}, 1, "", hostFailed},

		{"machine.start", "done", onHost, []string{"machine", "start", "dev"}, 0, "name: dev\nstate: running\n", ""},
		{"machine.start", "machine.already-running", onHost, []string{"machine", "start", "dev"}, 2, "",
			"error: machine.already-running: dev\n  the machine is running, and a running machine cannot be started\n  repair: nothing to do: it is up, and `machine list` shows it\n"},
		{"machine.start", "machine.already-running, as a document", onHost, []string{"machine", "start", "lab", "--json"}, 2,
			`{"error":{"code":"machine.already-running","type":"refused","subject":"lab","when":"the machine is running, and a running machine cannot be started","repair":"nothing to do: it is up, and ` + "`machine list`" + ` shows it"}}` + "\n", ""},
		{"machine.start", "machine.no-machine", onHost, []string{"machine", "start", "ghost"}, 2, "", noMachine},
		{"machine.start", "machine.bad-name", onHost, []string{"machine", "start", "Dev"}, 2, "", badName},
		{"machine.start", "machine.host-failed", offHost, []string{"machine", "start", "dev"}, 1, "",
			"error: machine.host-failed: dev: the host is unplugged\n  what runs the machines on this host did not answer as expected\n  repair: check that `machine list` answers, then run it again\n"},

		{"machine.watch", "done", onHost, []string{"machine", "watch"}, 0, "dev  running\nlab  running\n\ndev  stopped\nlab  running\n", ""},
		{"machine.watch", "done, a line a document", onHost, []string{"machine", "watch", "--json"}, 0,
			`{"machines":[{"name":"dev","state":"stopped"},{"name":"lab","state":"running"}]}` + "\n" + `{"machines":[{"name":"dev","state":"stopped"},{"name":"lab","state":"running"}]}` + "\n", ""},
		{"machine.watch", "machine.host-failed", offHost, []string{"machine", "watch"}, 1, "", hostFailed},

		{"machine.delete", "confirmation.needed", onHost, []string{"machine", "delete", "lab"}, 2, "",
			"error: confirmation.needed: the machine lab, its disk and everything on it\n  the call destroys what is named above, and nothing confirmed it\n  repair: read what is lost, then run it again with --yes\n"},
		{"machine.delete", "confirmation.needed, as a document", onHost, []string{"machine", "delete", "lab", "--json"}, 2,
			`{"error":{"code":"confirmation.needed","type":"needs-confirmation","subject":"the machine lab, its disk and everything on it","when":"the call destroys what is named above, and nothing confirmed it","repair":"read what is lost, then run it again with --yes"}}` + "\n", ""},
		{"machine.list", "nothing was deleted without the word", onHost, []string{"machine", "list"}, 0, "dev  stopped\nlab  running\n", ""},
		{"machine.delete", "done", onHost, []string{"machine", "delete", "lab", "--yes"}, 0, "name: lab\n", ""},
		{"machine.delete", "machine.no-machine", onHost, []string{"machine", "delete", "ghost", "--yes"}, 2, "", noMachine},
		{"machine.delete", "machine.bad-name", onHost, []string{"machine", "delete", "Dev", "--yes"}, 2, "", badName},
		{"machine.delete", "machine.host-failed", offHost, []string{"machine", "delete", "dev", "--yes"}, 1, "",
			"error: machine.host-failed: dev: the host is unplugged\n  what runs the machines on this host did not answer as expected\n  repair: check that `machine list` answers, then run it again\n"},
		{"machine.list", "the fleet at the end", onHost, []string{"machine", "list"}, 0, "dev  stopped\n", ""},
	}
	proven := map[string]bool{}
	for _, o := range outcomes {
		var stdout, stderr bytes.Buffer
		program := command.Program{Name: "spwn-next", Calls: o.calls, Out: &stdout, Err: &stderr}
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
