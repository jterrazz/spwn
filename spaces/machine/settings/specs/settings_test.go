package specs_test

import (
	"bytes"
	"context"
	"errors"
	"testing"

	"spwn.sh/core/call"
	"spwn.sh/core/command"
	"spwn.sh/core/failure"
	machines "spwn.sh/spaces/machine/machines/contract"
	"spwn.sh/spaces/machine/settings"
	"spwn.sh/spaces/machine/settings/contract"
	"spwn.sh/spaces/machine/settings/internal/domain"
	"spwn.sh/spaces/machine/settings/internal/infrastructure/fake"
)

// value: the brick this one needs, stood in for by its contract alone: a fleet of two machines, or a host down.
func fleet(answer func() (machines.Fleet, error)) *call.Router {
	peers := &call.Router{}
	peers.List(call.Bind(machines.List, func(context.Context, machines.FleetInput) (machines.Fleet, error) { return answer() }))
	return peers
}

type full struct{}

var errFull = errors.New("the disk is full")

func (full) Set(string, string, string) error            { return errFull }
func (full) Get(string, string) (string, bool, error)    { return "", false, errFull }

// value: a filler of the proofs: the slot is filled by code under a key the brick has never heard of.
var wallpaper = contract.Filler{Key: "wallpaper", Effect: func(machine, value string) (string, error) {
	if value == "none" {
		return "", errors.New("a wallpaper is a colour")
	}
	return "the wall of " + machine + " is " + value, nil
}}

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
	noMachine    = "error: settings.no-machine: ghost\n  this host has no machine of that name\n  repair: run `machines list` to read the names\n"
	unknown      = "error: settings.unknown-setting: volume\n  no entry of the store and no effect of the program declares this setting\n  repair: add `store/setting/<name>/entry.yaml`, or check the name\n"
	fleetFailed  = "error: settings.fleet-failed: dev: machines.host-failed\n  the fleet could not be read, so the machine could not be checked\n  repair: check that `machines list` answers, then run it again\n"
	storeFailed  = "error: settings.store-failed: timezone: the disk is full\n  the settings could not be read or written\n  repair: check the rights of the `.spwn/` and `store/` folders, then run it again\n"
	badValueTail = "\n  the setting does not take this value\n  repair: give one of the values the setting declares\n"
)

// invariant: every declared outcome of every call of the brick, once, through the command derived from its
// declaration. The slot is filled both ways: `timezone` by data, `wallpaper` by code. The streams are exact.
func TestEveryDeclaredOutcomeOfSettings(t *testing.T) {
	up := fleet(func() (machines.Fleet, error) {
		return machines.Fleet{Machines: []machines.Machine{{Name: "dev", State: "running"}, {Name: "lab", State: "stopped"}}}, nil
	})
	down := fleet(func() (machines.Fleet, error) { return machines.Fleet{}, machines.HostFailed.Of("") })
	store := fake.New(domain.Declared{Name: "timezone", Values: []string{"utc", "europe/paris"}})
	kept, offline, onFull := settings.Over(up, store, store, wallpaper), settings.Over(down, store, store, wallpaper), settings.Over(up, store, full{}, wallpaper)
	outcomes := []outcome{
		{"settings.set", "done", kept, []string{"settings", "set", "dev", "timezone", "utc"}, 0, "machine: dev\nname: timezone\nvalue: utc\neffect: kept\n", ""},
		{"settings.set", "done, as a document", kept, []string{"settings", "set", "dev", "timezone", "europe/paris", "--json"}, 0,
			`{"machine":"dev","name":"timezone","value":"europe/paris","effect":"kept"}` + "\n", ""},
		{"settings.set", "done, by the code that fills the slot", kept, []string{"settings", "set", "dev", "wallpaper", "blue"}, 0,
			"machine: dev\nname: wallpaper\nvalue: blue\neffect: the wall of dev is blue\n", ""},
		{"settings.get", "done", kept, []string{"settings", "get", "dev", "timezone"}, 0, "machine: dev\nname: timezone\nvalue: europe/paris\n", ""},
		{"settings.get", "done, as a document", kept, []string{"settings", "get", "dev", "wallpaper", "--json"}, 0,
			`{"machine":"dev","name":"wallpaper","value":"blue"}` + "\n", ""},

		{"settings.set", "settings.no-machine", kept, []string{"settings", "set", "ghost", "timezone", "utc"}, 2, "", noMachine},
		{"settings.get", "settings.no-machine", kept, []string{"settings", "get", "ghost", "timezone"}, 2, "", noMachine},
		{"settings.set", "settings.unknown-setting", kept, []string{"settings", "set", "dev", "volume", "3"}, 2, "", unknown},
		{"settings.get", "settings.unknown-setting", kept, []string{"settings", "get", "dev", "volume"}, 2, "", unknown},
		{"settings.set", "settings.bad-value", kept, []string{"settings", "set", "dev", "timezone", "mars"}, 2, "",
			"error: settings.bad-value: timezone=mars" + badValueTail},
		{"settings.set", "settings.bad-value, refused by the code that fills the slot", kept, []string{"settings", "set", "dev", "wallpaper", "none"}, 2, "",
			"error: settings.bad-value: wallpaper=none: a wallpaper is a colour" + badValueTail},
		{"settings.get", "settings.not-set", kept, []string{"settings", "get", "lab", "timezone"}, 2, "",
			"error: settings.not-set: timezone\n  the setting was never set on this machine\n  repair: set it first with `settings set`\n"},
		{"settings.get", "settings.not-set, as a document", kept, []string{"settings", "get", "lab", "timezone", "--json"}, 2,
			`{"error":{"code":"settings.not-set","type":"not-found","subject":"timezone","when":"the setting was never set on this machine","repair":"set it first with ` + "`settings set`" + `"}}` + "\n", ""},

		{"settings.set", "settings.fleet-failed", offline, []string{"settings", "set", "dev", "timezone", "utc"}, 1, "", fleetFailed},
		{"settings.get", "settings.fleet-failed", offline, []string{"settings", "get", "dev", "timezone"}, 1, "", fleetFailed},
		{"settings.set", "settings.store-failed", onFull, []string{"settings", "set", "dev", "timezone", "utc"}, 1, "", storeFailed},
		{"settings.get", "settings.store-failed", onFull, []string{"settings", "get", "dev", "timezone"}, 1, "", storeFailed},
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
	for _, handler := range kept {
		meta := handler.Meta()
		if !proven[meta.Name+" done"] {
			t.Errorf("%s has no specification of its success", meta.Name)
		}
		for _, mode := range meta.Errors {
			if !proven[meta.Name+" "+string(mode.Code)] {
				t.Errorf("%s declares %s and no specification proves it", meta.Name, mode.Code)
			}
		}
	}
}
