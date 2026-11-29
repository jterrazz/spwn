package specs_test

import (
	"bytes"
	"context"
	"errors"
	"testing"

	"spwn.sh/core/call"
	"spwn.sh/core/command"
	"spwn.sh/core/failure"
	"spwn.sh/spaces/machine/machines"
	"spwn.sh/spaces/machine/machines/internal/domain"
	"spwn.sh/spaces/machine/machines/internal/infrastructure/fake"
)

type unplugged struct{}

var errUnplugged = errors.New("the host is unplugged")

func (unplugged) Machines(context.Context) ([]domain.Machine, error) { return nil, errUnplugged }
func (unplugged) Start(context.Context, string) error                { return errUnplugged }
func (unplugged) Delete(context.Context, string) error               { return errUnplugged }
func (unplugged) Watch(context.Context, func()) error                { return errUnplugged }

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
	hostFailed = "error: machines.host-failed: the host is unplugged\n  what runs the machines on this host did not answer as expected\n  repair: check that `machines list` answers, then run it again\n"
	noMachine  = "error: machines.no-machine: ghost\n  this host has no machine of that name\n  repair: run `machines list` to read the names\n"
	badName    = "error: machines.bad-name: Dev\n  the machine's name is not 1 to 63 lowercase letters, digits and dashes, a dash never first\n  repair: name it like `dev` or `build-2`\n"
)

// invariant: every declared outcome of every call of the brick, once, through the command derived from its
// declaration, over one host held in memory that the outcomes change in order. The streams are exact.
func TestEveryDeclaredOutcomeOfMachines(t *testing.T) {
	host := fake.New(domain.Machine{Name: "dev", State: domain.Stopped}, domain.Machine{Name: "lab", State: domain.Running})
	host.Changes = []domain.Machine{{Name: "dev", State: domain.Stopped}}
	onHost, offHost := machines.Over(host), machines.Over(unplugged{})
	outcomes := []outcome{
		{"machines.list", "done", onHost, []string{"machines", "list"}, 0, "dev  stopped\nlab  running\n", ""},
		{"machines.list", "done, as a document", onHost, []string{"machines", "list", "--json"}, 0,
			`{"machines":[{"name":"dev","state":"stopped"},{"name":"lab","state":"running"}]}` + "\n", ""},
		{"machines.list", "machines.host-failed", offHost, []string{"machines", "list"}, 1, "", hostFailed},

		{"machines.start", "done", onHost, []string{"machines", "start", "dev"}, 0, "name: dev\nstate: running\n", ""},
		{"machines.start", "machines.already-running", onHost, []string{"machines", "start", "dev"}, 2, "",
			"error: machines.already-running: dev\n  the machine is running, and a running machine cannot be started\n  repair: nothing to do: it is up, and `machines list` shows it\n"},
		{"machines.start", "machines.already-running, as a document", onHost, []string{"machines", "start", "lab", "--json"}, 2,
			`{"error":{"code":"machines.already-running","type":"refused","subject":"lab","when":"the machine is running, and a running machine cannot be started","repair":"nothing to do: it is up, and ` + "`machines list`" + ` shows it"}}` + "\n", ""},
		{"machines.start", "machines.no-machine", onHost, []string{"machines", "start", "ghost"}, 2, "", noMachine},
		{"machines.start", "machines.bad-name", onHost, []string{"machines", "start", "Dev"}, 2, "", badName},
		{"machines.start", "machines.host-failed", offHost, []string{"machines", "start", "dev"}, 1, "",
			"error: machines.host-failed: dev: the host is unplugged\n  what runs the machines on this host did not answer as expected\n  repair: check that `machines list` answers, then run it again\n"},

		{"machines.watch", "done", onHost, []string{"machines", "watch"}, 0, "dev  running\nlab  running\n\ndev  stopped\nlab  running\n", ""},
		{"machines.watch", "done, a line a document", onHost, []string{"machines", "watch", "--json"}, 0,
			`{"machines":[{"name":"dev","state":"stopped"},{"name":"lab","state":"running"}]}` + "\n" + `{"machines":[{"name":"dev","state":"stopped"},{"name":"lab","state":"running"}]}` + "\n", ""},
		{"machines.watch", "machines.host-failed", offHost, []string{"machines", "watch"}, 1, "", hostFailed},

		{"machines.delete", "confirmation.needed", onHost, []string{"machines", "delete", "lab"}, 2, "",
			"error: confirmation.needed: the machine lab, its disk and everything on it\n  the call destroys what is named above, and nothing confirmed it\n  repair: read what is lost, then run it again with --yes\n"},
		{"machines.delete", "confirmation.needed, as a document", onHost, []string{"machines", "delete", "lab", "--json"}, 2,
			`{"error":{"code":"confirmation.needed","type":"needs-confirmation","subject":"the machine lab, its disk and everything on it","when":"the call destroys what is named above, and nothing confirmed it","repair":"read what is lost, then run it again with --yes"}}` + "\n", ""},
		{"machines.list", "nothing was deleted without the word", onHost, []string{"machines", "list"}, 0, "dev  stopped\nlab  running\n", ""},
		{"machines.delete", "done", onHost, []string{"machines", "delete", "lab", "--yes"}, 0, "name: lab\n", ""},
		{"machines.delete", "machines.no-machine", onHost, []string{"machines", "delete", "ghost", "--yes"}, 2, "", noMachine},
		{"machines.delete", "machines.bad-name", onHost, []string{"machines", "delete", "Dev", "--yes"}, 2, "", badName},
		{"machines.delete", "machines.host-failed", offHost, []string{"machines", "delete", "dev", "--yes"}, 1, "",
			"error: machines.host-failed: dev: the host is unplugged\n  what runs the machines on this host did not answer as expected\n  repair: check that `machines list` answers, then run it again\n"},
		{"machines.list", "the fleet at the end", onHost, []string{"machines", "list"}, 0, "dev  stopped\n", ""},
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
