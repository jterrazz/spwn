package specs_test

import (
	"context"
	"errors"
	"testing"

	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/machine/machine"
	"spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machine/internal/application"
	"spwn.sh/core/machine/machine/internal/domain"
	"spwn.sh/core/machine/machine/specs/fake"
	mac "spwn.sh/core/machine/machine/specs/replaced"
)

type unplugged struct{}

var errUnplugged = errors.New("the host is unplugged")

func (unplugged) Machines(context.Context) ([]domain.Machine, error) { return nil, errUnplugged }
func (unplugged) Start(context.Context, string) error                { return errUnplugged }
func (unplugged) Delete(context.Context, string) error               { return errUnplugged }
func (unplugged) Create(context.Context, domain.Order) error         { return errUnplugged }
func (unplugged) Resize(context.Context, string, domain.Size) error  { return errUnplugged }
func (unplugged) Rename(context.Context, string, string) error       { return errUnplugged }
func (unplugged) Stop(context.Context, string) error                 { return errUnplugged }
func (unplugged) Watch(context.Context, func()) error                { return errUnplugged }
func (unplugged) Run(context.Context, string, []string) (string, int, error) {
	return "", 0, errUnplugged
}
func (unplugged) Console(context.Context, string, int) ([]string, error) { return nil, errUnplugged }

// value: the engine's own host while the released Spwn's engine answers: its hypervisor is never opened, so it lists,
// makes and starts nothing.
type besideReleased struct{ unplugged }

var errBeside = contract.ReleasedAnswers.Of(releasedSocket)

func (besideReleased) Machines(context.Context) ([]domain.Machine, error) { return nil, errBeside }
func (besideReleased) Create(context.Context, domain.Order) error         { return errBeside }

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

var errUnreadable = errors.New("the records are unreadable")

const reachedBox = `{"machine":"box","address":"192.168.64.9","config":"/state/ssh/config"}` + "\n"

// value: the print pinned for each machine of the proofs that has one: `box` and `off`, never `loose`.
func pins(_ context.Context, name string) (string, error) {
	if name == "loose" {
		return "", nil
	}
	return "SHA256:" + name, nil
}

// value: the calls of a fleet whose machines the engine made, reached under the pins handed, at one address.
func reachable(pinned func(ctx context.Context, name string) (string, error)) []call.Handler {
	host := fake.New(domain.Machine{Name: "box", State: domain.Running}, domain.Machine{Name: "off", State: domain.Stopped}, domain.Machine{Name: "loose", State: domain.Running})
	machines := application.Machines{Host: host, Reaching: &application.Reaching{
		Pinned:  pinned,
		Address: func(context.Context, string) (string, error) { return "192.168.64.9", nil },
		Spell:   func(context.Context) error { return nil },
		Config:  "/state/ssh/config",
	}}
	return []call.Handler{call.Bind(contract.SSH, machines.SSH), call.Bind(contract.Exec, machines.Exec)}
}

// invariant: the released Spwn holds This Mac whatever runs the machines, and every machine of the fleet it runs; a
// machine of the fleet the engine makes is the engine's own.
func TestTheReleasedSpwnHoldsThisMacAndEveryMachineItRuns(t *testing.T) {
	world := &mac.Released{Agent: true, Listed: []mac.Listed{{Name: "dev", State: "running"}}}
	released := machine.Replaced(world.Runner(), world.Installs(), mac.Home, mac.Variable, nil, true, false)
	own := machine.Own(nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil)
	for _, step := range []struct {
		fleet   machine.Fleet
		name    string
		holds   bool
		because string
	}{
		{released, extension.ThisMac, true, "This Mac beside the released Spwn's machines"},
		{released, "dev", true, "a machine the released Spwn runs"},
		{own, extension.ThisMac, true, "This Mac beside the engine's own machines"},
		{own, "dev", false, "a machine the engine makes"},
	} {
		if got := step.fleet.Holds(step.name); got != step.holds {
			t.Errorf("%s: held %v, want %v", step.because, got, step.holds)
		}
	}
}

// invariant: every declared outcome of every call of the brick, once, through the command derived from its
// declaration, over one host held in memory that the outcomes change in order. The streams are exact.
func TestEveryDeclaredOutcomeOfMachines(t *testing.T) {
	host := fake.New(domain.Machine{Name: "dev", State: domain.Stopped}, domain.Machine{Name: "lab", State: domain.Running})
	host.Changes = []domain.Machine{{Name: "dev", State: domain.Stopped}}
	pages := []contract.Page{{ID: "notes", Title: "Notes", Icon: "layers", Order: 1, Pattern: "table", Call: "notes.read"}, {ID: "graph", Title: "Graph", Icon: "pulse", Order: 2, Pattern: "dashboard", Call: "graph.read", Code: "graph"}}
	onHost, offHost := machine.Over(host, pages).Calls, machine.Over(unplugged{}, pages).Calls
	world := &mac.Released{Agent: true, Listed: []mac.Listed{{Name: "dev", State: "stopped"}}}
	onReleased := machine.Replaced(world.Runner(), world.Installs(), mac.Home, mac.Variable, pages, false, false).Calls
	running := &mac.Released{Agent: true, Listed: []mac.Listed{{Name: "dev", State: "running"}}}
	onRunning := machine.Replaced(running.Runner(), running.Installs(), mac.Home, mac.Variable, pages, false, false).Calls
	host.Images, host.Disk = []string{"base"}, 50
	macs := fake.New(
		domain.Machine{Name: "one", State: domain.Running, System: domain.MacOS},
		domain.Machine{Name: "two", State: domain.Running, System: domain.MacOS},
		domain.Machine{Name: "three", State: domain.Stopped, System: domain.MacOS},
	)
	onMacs := machine.Over(macs, pages).Calls
	onBeside := machine.Over(besideReleased{}, pages).Calls
	unlocked := fake.New(domain.Machine{Name: "mac-1", State: domain.Stopped, System: domain.MacOS})
	unlocked.Unlocked = []string{"mac-1"}
	onUnlocked := machine.Over(unlocked, pages).Calls
	unkept := fake.New(domain.Machine{Name: "pinless", State: domain.Stopped}, domain.Machine{Name: "keyless", State: domain.Stopped})
	unkept.Fails = map[string]failure.Mode{"pinless": contract.Unpinned, "keyless": contract.Unreached}
	onUnkept := machine.Over(unkept, pages).Calls
	host.Consoles = map[string][]string{"dev": {"boot 1", "boot 2", "login: ready"}}
	onCopy := []call.Handler{call.Bind(contract.Copy, copier(t).copier.Copy)}
	onReach, onUnreached := reachable(pins), reachable(func(context.Context, string) (string, error) { return "", errUnreadable })
	outcomes := []outcome{
		{"machines.ssh", "done", onReach, []string{"machines", "ssh", "box"}, 0, reachedBox, ""},
		{"machines.ssh", "machine.bad-name", onReach, []string{"machines", "ssh", "Box"}, 2, "", "machine.bad-name: Box"},
		{"machines.ssh", "machine.no-machine", onReach, []string{"machines", "ssh", "ghost"}, 2, "", noMachine},
		{"machines.ssh", "machine.elsewhere", onReach, []string{"machines", "ssh", "mini/build"}, 2, "", "machine.elsewhere: mini"},
		{"machines.ssh", "machine.not-running", onReach, []string{"machines", "ssh", "off"}, 2, "", "machine.not-running: off"},
		{"machines.ssh", "machine.unpinned", onReach, []string{"machines", "ssh", "loose"}, 2, "", "machine.unpinned: loose"},
		{"machines.ssh", "machine.released", onHost, []string{"machines", "ssh", "lab"}, 2, "", "machine.released: lab"},
		{"machines.ssh", "machine.host-failed", onUnreached, []string{"machines", "ssh", "box"}, 1, "", "machine.host-failed: box: the records are unreadable"},
		{"machines.exec", "done", onReach, []string{"machines", "exec", "box", "--", "uname", "-a"}, 0, reachedBox, ""},
		{"machines.exec", "machine.bad-name", onReach, []string{"machines", "exec", "Box", "--", "uname"}, 2, "", "machine.bad-name: Box"},
		{"machines.exec", "machine.bad-command", onReach, []string{"machines", "exec", "box", "--", "a\x00b"}, 2, "", "machine.bad-command: box"},
		{"machines.exec", "machine.no-machine", onReach, []string{"machines", "exec", "ghost", "--", "uname"}, 2, "", noMachine},
		{"machines.exec", "machine.elsewhere", onReach, []string{"machines", "exec", "mini/build", "--", "uname"}, 2, "", "machine.elsewhere: mini"},
		{"machines.exec", "machine.not-running", onReach, []string{"machines", "exec", "off", "--", "uname"}, 2, "", "machine.not-running: off"},
		{"machines.exec", "machine.unpinned", onReach, []string{"machines", "exec", "loose", "--", "uname"}, 2, "", "machine.unpinned: loose"},
		{"machines.exec", "machine.released", onHost, []string{"machines", "exec", "lab", "--", "uname"}, 2, "", "machine.released: lab"},
		{"machines.exec", "machine.host-failed", onUnreached, []string{"machines", "exec", "box", "--", "uname"}, 1, "", "machine.host-failed: box: the records are unreadable"},

		{"machines.logs", "done", onHost, []string{"machines", "logs", "dev"}, 0, `{"name":"dev","lines":["boot 1","boot 2","login: ready"]}` + "\n", ""},
		{"machines.logs", "done, its last lines", onHost, []string{"machines", "logs", "dev", "--lines", "1"}, 0, `{"name":"dev","lines":["login: ready"]}` + "\n", ""},
		{"machines.logs", "done, a machine that never ran", onHost, []string{"machines", "logs", "lab"}, 0, `{"name":"lab","lines":[]}` + "\n", ""},
		{"machines.logs", "machine.bad-lines", onHost, []string{"machines", "logs", "dev", "--lines", "10001"}, 2, "", "machine.bad-lines: 10001"},
		{"machines.logs", "machine.no-machine", onHost, []string{"machines", "logs", "ghost"}, 2, "", noMachine},
		{"machines.logs", "machine.bad-name", onHost, []string{"machines", "logs", "Dev"}, 2, "", badName},
		{"machines.logs", "machine.host-failed", offHost, []string{"machines", "logs", "dev"}, 1, "", hostFailedDev},
		{"machines.logs", "machine.released", onReleased, []string{"machines", "logs", "dev"}, 2, "", "machine.released: dev"},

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
		{"machines.start", "machine.released-answers", onBeside, []string{"machines", "start", "dev"}, 2, "", "machine.released-answers: " + releasedSocket},

		{"machines.watch", "done", onHost, []string{"machines", "watch"}, 0,
			`{"machines":[{"name":"dev","state":"running"},{"name":"lab","state":"running"}]}` + "\n" + `{"machines":[{"name":"dev","state":"stopped"},{"name":"lab","state":"running"}]}` + "\n", ""},
		{"machines.watch", "machine.host-failed", offHost, []string{"machines", "watch"}, 1, "", hostFailed},

		{"machines.start", "machine.two-macs", onMacs, []string{"machines", "start", "three"}, 2, "", "machine.two-macs: three: one and two run"},
		{"machines.start", "machine.unlocked", onUnlocked, []string{"machines", "start", "mac-1"}, 1, "", "machine.unlocked: mac-1"},
		{"machines.start", "machine.unpinned", onUnkept, []string{"machines", "start", "pinless"}, 2, "", "machine.unpinned: pinless"},
		{"machines.start", "machine.unreached", onUnkept, []string{"machines", "start", "keyless"}, 1, "", "machine.unreached: keyless"},

		{"machines.delete", "confirmation.needed", onHost, []string{"machines", "delete", "lab"}, 2, "", "confirmation.name-needed: the machine lab, its disk and everything on it"},
		{"machines.list", "nothing was deleted without the word", onHost, []string{"machines", "list"}, 0, `{"machines":[{"name":"dev","state":"stopped"},{"name":"lab","state":"running"}]}` + "\n", ""},
		{"machines.delete", "the word --yes is no name", onHost, []string{"machines", "delete", "lab", "--yes"}, 2, "", "command.bad-usage: spwn machines delete <name> [--confirm <name>] [--json]"},
		{"machines.delete", "another name typed", onHost, []string{"machines", "delete", "lab", "--confirm", "dev"}, 2, "", "confirmation.mismatch: dev"},
		{"machines.list", "nothing was deleted without the name", onHost, []string{"machines", "list"}, 0, `{"machines":[{"name":"dev","state":"stopped"},{"name":"lab","state":"running"}]}` + "\n", ""},
		{"machines.delete", "machine.running", onHost, []string{"machines", "delete", "lab", "--confirm", "lab"}, 2, "", "machine.running: lab"},
		{"machines.stop", "confirmation.needed", onHost, []string{"machines", "stop", "lab"}, 2, "", "confirmation.needed: what runs on the machine lab and was not saved"},
		{"machines.stop", "done", onHost, []string{"machines", "stop", "lab", "--yes"}, 0, `{"name":"lab","state":"stopped"}` + "\n", ""},
		{"machines.stop", "machine.no-machine", onHost, []string{"machines", "stop", "ghost", "--yes"}, 2, "", noMachine},
		{"machines.stop", "machine.bad-name", onHost, []string{"machines", "stop", "Dev", "--yes"}, 2, "", badName},
		{"machines.stop", "machine.host-failed", offHost, []string{"machines", "stop", "dev", "--yes"}, 1, "", hostFailedDev},
		{"machines.stop", "machine.released", onRunning, []string{"machines", "stop", "dev", "--yes"}, 2, "", "machine.released: dev"},
		{"machines.delete", "done", onHost, []string{"machines", "delete", "lab", "--confirm", "lab"}, 0, `{"name":"lab"}` + "\n", ""},
		{"machines.delete", "machine.no-machine", onHost, []string{"machines", "delete", "ghost", "--confirm", "ghost"}, 2, "", noMachine},
		{"machines.delete", "machine.bad-name", onHost, []string{"machines", "delete", "Dev", "--confirm", "Dev"}, 2, "", badName},
		{"machines.delete", "machine.host-failed", offHost, []string{"machines", "delete", "dev", "--confirm", "dev"}, 1, "", hostFailedDev},
		{"machines.delete", "machine.released", onReleased, []string{"machines", "delete", "dev", "--confirm", "dev"}, 2, "", "machine.released: dev"},
		{"machines.create", "done", onHost, []string{"machines", "create", "new", "--image", "base"}, 0, `{"name":"new","state":"stopped","disk":50}` + "\n", ""},
		{"machines.create", "machine.taken", onHost, []string{"machines", "create", "dev", "--image", "base"}, 2, "", "machine.taken: dev"},
		{"machines.create", "machine.no-image", onHost, []string{"machines", "create", "box", "--image", "ghost"}, 2, "", "machine.no-image: ghost"},
		{"machines.create", "machine.bad-name", onHost, []string{"machines", "create", "Dev", "--image", "base"}, 2, "", badName},
		{"machines.create", "machine.host-failed", offHost, []string{"machines", "create", "box", "--image", "base"}, 1, "", "machine.host-failed: box: the host is unplugged"},
		{"machines.create", "machine.released", onReleased, []string{"machines", "create", "box", "--image", "base"}, 2, "", "machine.released: box"},
		{"machines.create", "machine.released-answers", onBeside, []string{"machines", "create", "box", "--image", "base"}, 2, "", "machine.released-answers: " + releasedSocket},
		{"machines.list", "the fleet after the makes", onHost, []string{"machines", "list"}, 0, `{"machines":[{"name":"dev","state":"stopped"},{"name":"new","state":"stopped","disk":50}]}` + "\n", ""},

		{"machines.create", "machine.bad-size", onHost, []string{"machines", "create", "box", "--image", "base", "--memory", "8X"}, 2, "", "machine.bad-size: 8X"},
		{"machines.create", "machine.bad-mount", onHost, []string{"machines", "create", "box", "--image", "base", "--mount", ".ssh"}, 2, "", "machine.bad-mount: .ssh"},
		{"machines.create", "machine.small-disk", onHost, []string{"machines", "create", "box", "--image", "base", "--disk", "10G"}, 2, "", "machine.small-disk: box: 10G asked, 50G at least"},
		{"machines.create", "done, a throwaway", onHost, []string{"machines", "create", "tmp", "--image", "base", "--ephemeral"}, 0, `{"name":"tmp","state":"stopped","disk":50,"ephemeral":true}` + "\n", ""},

		{"machines.edit", "done", onHost, []string{"machines", "edit", "dev", "--disk", "60G"}, 0, `{"name":"dev","state":"stopped","disk":60}` + "\n", ""},
		{"machines.edit", "machine.small-disk", onHost, []string{"machines", "edit", "dev", "--disk", "55G"}, 2, "", "machine.small-disk: dev: 55G asked, 60G at least"},
		{"machines.cp", "done", onCopy, []string{"machines", "cp", report, "build:."}, 0, `{"source":"` + report + `","destination":"build:~/report.pdf","bytes":11}` + "\n", ""},
		{"machines.cp", "machine.exists", onCopy, []string{"machines", "cp", report, "build:."}, 2, "", "machine.exists: build:~/report.pdf"},
		{"machines.cp", "machine.bad-path", onCopy, []string{"machines", "cp", macHome + "/.ssh/config", "build:."}, 2, "", "machine.bad-path: " + macHome + "/.ssh/config"},
		{"machines.cp", "machine.bad-name", onCopy, []string{"machines", "cp", report, "Dev:."}, 2, "", badName},
		{"machines.cp", "machine.no-machine", onCopy, []string{"machines", "cp", report, "ghost:."}, 2, "", noMachine},
		{"machines.cp", "machine.not-running", onCopy, []string{"machines", "cp", report, "off:."}, 2, "", "machine.not-running: off"},
		{"machines.cp", "machine.unpinned", onCopy, []string{"machines", "cp", report, "raw:."}, 2, "", "machine.unpinned: raw"},
		{"machines.cp", "machine.unreached", onCopy, []string{"machines", "cp", report, "far:."}, 1, "", "machine.unreached: far: no route to it"},
		{"machines.cp", "machine.released", onReleased, []string{"machines", "cp", "dev:report.pdf", macHome + "/Downloads"}, 2, "", "machine.released: dev"},
		{"machines.cp", "machine.host-failed", offHost, []string{"machines", "cp", "dev:report.pdf", macHome + "/Downloads"}, 1, "", "machine.host-failed: dev: the host is unplugged"},
		{"machines.edit", "machine.taken", onHost, []string{"machines", "edit", "dev", "--name", "new"}, 2, "", "machine.taken: new"},
		{"machines.edit", "machine.bad-size", onHost, []string{"machines", "edit", "dev", "--cpus", "zero"}, 2, "", "machine.bad-size: zero"},
		{"machines.edit", "machine.no-machine", onHost, []string{"machines", "edit", "ghost", "--memory", "8G"}, 2, "", noMachine},
		{"machines.edit", "machine.bad-name", onHost, []string{"machines", "edit", "Dev", "--memory", "8G"}, 2, "", badName},
		{"machines.edit", "machine.running", onMacs, []string{"machines", "edit", "one", "--memory", "8G"}, 2, "", "machine.running: one"},
		{"machines.edit", "machine.released", onReleased, []string{"machines", "edit", "dev", "--memory", "8G"}, 2, "", "machine.released: dev"},
		{"machines.edit", "machine.host-failed", offHost, []string{"machines", "edit", "dev", "--memory", "8G"}, 1, "", hostFailedDev},

		{"machines.restart", "confirmation.needed", onHost, []string{"machines", "restart", "dev"}, 2, "", "confirmation.needed: what runs on the machine dev and was not saved"},
		{"machines.restart", "done", onHost, []string{"machines", "restart", "dev", "--yes"}, 0, `{"name":"dev","state":"running"}` + "\n", ""},
		{"machines.restart", "machine.no-machine", onHost, []string{"machines", "restart", "ghost", "--yes"}, 2, "", noMachine},
		{"machines.restart", "machine.bad-name", onHost, []string{"machines", "restart", "Dev", "--yes"}, 2, "", badName},
		{"machines.restart", "machine.host-failed", offHost, []string{"machines", "restart", "dev", "--yes"}, 1, "", hostFailedDev},
		{"machines.restart", "machine.released", onRunning, []string{"machines", "restart", "dev", "--yes"}, 2, "", "machine.released: dev"},
		{"machines.restart", "machine.two-macs", onMacs, []string{"machines", "restart", "three", "--yes"}, 2, "", "machine.two-macs: three: one and two run"},

		{"machines.cleanup", "confirmation.needed", onHost, []string{"machines", "cleanup"}, 2, "", "confirmation.needed: every throwaway machine that is stopped, its disk and everything on it"},
		{"machines.cleanup", "machine.kept", onHost, []string{"machines", "cleanup", "dev", "--yes"}, 2, "", "machine.kept: dev"},
		{"machines.cleanup", "machine.no-machine", onHost, []string{"machines", "cleanup", "ghost", "--yes"}, 2, "", noMachine},
		{"machines.cleanup", "machine.bad-name", onHost, []string{"machines", "cleanup", "Dev", "--yes"}, 2, "", badName},
		{"machines.cleanup", "machine.host-failed", offHost, []string{"machines", "cleanup", "--yes"}, 1, "", hostFailed},
		{"machines.cleanup", "done", onHost, []string{"machines", "cleanup", "--yes"}, 0, `{"deleted":["tmp"],"running":[]}` + "\n", ""},
		{"machines.list", "the fleet at the end: the kept machines alone", onHost, []string{"machines", "list"}, 0, `{"machines":[{"name":"dev","state":"running","disk":60},{"name":"new","state":"stopped","disk":50}]}` + "\n", ""},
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
