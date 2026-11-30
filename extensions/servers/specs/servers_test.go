package specs_test

import (
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/extensions/servers"
	"spwn.sh/specs/systems"
	"spwn.sh/specs/systems/program"
)

// value: an Ubuntu machine that answers, on whose loopback a process answers 200 at port 50080, so a check of that URL
// answers healthy; a check of a host of `.invalid` resolves to nothing, so it is silent.
func web() *extensiontest.Machine {
	system := systems.Ubuntu()
	system.Ground.Listening = []program.Listener{{Address: "127.0.0.1", Port: 50080, HTTP: 200}}
	return extensiontest.NewMachine("web", servers.Extension()).On(system)
}

// value: what a server no beat read yet tells of its keeping: no try to bring it back, and no uptime.
const unread = `,"restarts":0,"looping":false,"since":"","availability":"","incidents":0`

func TestTheExtensionConformsToTheAPI(t *testing.T) {
	extensiontest.Conforms(t, servers.Extension())
}

// invariant: a machine is no server until it is enabled there: the list answers none, and nothing runs on it.
func TestAMachineIsNoServerUntilItIsEnabled(t *testing.T) {
	machine := web()
	exit, answered, refused := machine.Command("servers", "list", "--on", "web")
	if exit != 0 || answered != `{"servers":[]}`+"\n" || refused != "" {
		t.Errorf("exit %d, answered %q, refused %q", exit, answered, refused)
	}
	if len(machine.Ran) != 0 {
		t.Errorf("a list of a machine that is no server ran %q", machine.Ran)
	}
}

// invariant: enabling a server widens what the machine exposes, so it asks the machine's name typed again: asked
// without it, with `--yes` or with another name, it changes nothing.
func TestAnEnableAsksTheMachinesNameTyped(t *testing.T) {
	machine := web()
	for _, c := range []struct {
		args    []string
		refused string
	}{
		{[]string{"servers", "enable", "--on", "web"}, "confirmation.name-needed: the machine becomes a server"},
		{[]string{"servers", "enable", "--on", "web", "--yes"}, "command.bad-usage"},
		{[]string{"servers", "enable", "--on", "web", "--confirm", "db"}, "confirmation.mismatch: db"},
	} {
		if exit, _, refused := machine.Command(c.args...); exit == 0 || !strings.HasPrefix(refused, c.refused) {
			t.Errorf("%v: exit %d, refused %q", c.args, exit, refused)
		}
	}
	if _, answered, _ := machine.Command("servers", "list", "--on", "web"); answered != `{"servers":[]}`+"\n" {
		t.Errorf("an enable not confirmed made a server: %s", answered)
	}
}

// invariant: an enable confirmed by the machine's name makes it a server, keeps its check, and answers whether the
// machine and its check answer; the list then says it.
func TestAnEnabledServerIsListedWithItsHealth(t *testing.T) {
	machine := web()
	exit, answered, refused := machine.Command("servers", "enable", "--on", "web", "--check", "http://127.0.0.1:50080/health", "--confirm", "web")
	want := `{"machine":"web","server":true,"check":"http://127.0.0.1:50080/health","up":true,"health":"answers"` + unread + `}` + "\n"
	if exit != 0 || answered != want || refused != "" {
		t.Fatalf("exit %d\n answered %q\n     want %q\n refused %q", exit, answered, want, refused)
	}
	if _, answered, _ := machine.Command("servers", "list", "--on", "web"); answered != `{"servers":[`+strings.TrimSuffix(want, "\n")+`]}`+"\n" {
		t.Errorf("the list says %s", answered)
	}
}

// invariant: a check given again replaces the one kept; a check that does not answer healthy is said, never acted on;
// an enable with no check keeps the one there.
func TestACheckGivenAgainReplacesTheOneKept(t *testing.T) {
	machine := web()
	machine.Command("servers", "enable", "--on", "web", "--check", "http://127.0.0.1:50080/health", "--confirm", "web")
	_, answered, _ := machine.Command("servers", "enable", "--on", "web", "--check", "db.invalid:5432", "--confirm", "web")
	if want := `{"machine":"web","server":true,"check":"db.invalid:5432","up":true,"health":"silent"` + unread + `}` + "\n"; answered != want {
		t.Errorf("answered %q\n    want %q", answered, want)
	}
	if _, answered, _ := machine.Command("servers", "enable", "--on", "web", "--confirm", "web"); !strings.Contains(answered, `"check":"db.invalid:5432"`) {
		t.Errorf("an enable with no check lost the one kept: %s", answered)
	}
	if slices.ContainsFunc(machine.Ran, func(ran string) bool {
		return !strings.HasPrefix(ran, "true") && !strings.HasPrefix(ran, "curl ") && !strings.HasPrefix(ran, "nc ")
	}) {
		t.Errorf("a server ran more than its reads: %q", machine.Ran)
	}
}

// invariant: a check that is none is refused before anything changes, the machine still no server.
func TestACheckThatIsNoneChangesNothing(t *testing.T) {
	machine := web()
	exit, _, refused := machine.Command("servers", "enable", "--on", "web", "--check", "-e:80", "--confirm", "web")
	if exit != 2 || refused != "servers.bad-check: -e:80" {
		t.Errorf("exit %d, refused %q", exit, refused)
	}
	if _, answered, _ := machine.Command("servers", "list", "--on", "web"); answered != `{"servers":[]}`+"\n" || len(machine.Ran) != 0 {
		t.Errorf("a refused check changed %s, ran %q", answered, machine.Ran)
	}
}

// invariant: a server whose machine does not answer is listed, unreached, and its check is not asked.
func TestAServerThatDoesNotAnswerIsUnreached(t *testing.T) {
	machine := web()
	machine.Command("servers", "enable", "--on", "web", "--check", "http://127.0.0.1:50080/health", "--confirm", "web")
	machine.Unplug()
	_, answered, _ := machine.Command("servers", "list", "--on", "web")
	if want := `{"servers":[{"machine":"web","server":true,"check":"http://127.0.0.1:50080/health","up":false,"health":"unreached"` + unread + `}]}` + "\n"; answered != want {
		t.Errorf("answered %q\n    want %q", answered, want)
	}
}

// invariant: a disable asks yes, then makes the server an ordinary machine: it keeps running and is only read, its
// check is kept for the next enable, and a machine that is no server is refused.
func TestADisableStopsServingAndKeepsTheCheck(t *testing.T) {
	machine := web()
	machine.Command("servers", "enable", "--on", "web", "--check", "http://127.0.0.1:50080/health", "--confirm", "web")
	if exit, _, refused := machine.Command("servers", "disable", "--on", "web"); exit == 0 || !strings.HasPrefix(refused, "confirmation.needed: ") {
		t.Errorf("a disable with no word: exit %d, refused %q", exit, refused)
	}
	ran := len(machine.Ran)
	exit, answered, refused := machine.Command("servers", "disable", "--on", "web", "--yes")
	if want := `{"machine":"web","server":false,"check":"http://127.0.0.1:50080/health","up":true,"health":"answers"` + unread + `}` + "\n"; exit != 0 || answered != want || refused != "" {
		t.Errorf("exit %d\n answered %q\n     want %q\n refused %q", exit, answered, want, refused)
	}
	if reads := []string{"true", "curl -fsS -o /dev/null --max-time 5 -- http://127.0.0.1:50080/health"}; !slices.Equal(machine.Ran[ran:], reads) {
		t.Errorf("a disable ran %q on the machine, want its reads %q", machine.Ran[ran:], reads)
	}
	if _, answered, _ := machine.Command("servers", "list", "--on", "web"); answered != `{"servers":[]}`+"\n" {
		t.Errorf("a disabled server is still listed: %s", answered)
	}
	if exit, _, refused := machine.Command("servers", "disable", "--on", "web", "--yes"); exit != 2 || refused != "servers.not-a-server: web" {
		t.Errorf("a disable of no server: exit %d, refused %q", exit, refused)
	}
	if _, answered, _ := machine.Command("servers", "enable", "--on", "web", "--confirm", "web"); !strings.Contains(answered, `"check":"http://127.0.0.1:50080/health"`) {
		t.Errorf("enabled again, the server lost its check: %s", answered)
	}
}

// invariant: the Machinefile the machine follows wins: a file that says off refuses an enable, one that says on
// refuses a disable, each changing nothing; a file that says on lets an enable keep its check.
func TestTheFileTheMachineFollowsDecides(t *testing.T) {
	off := web().Follows("Machinefile", false)
	if exit, _, refused := off.Command("servers", "enable", "--on", "web", "--check", "db.invalid:5432", "--confirm", "web"); exit != 2 || refused != "servers.declared: Machinefile: servers: off" {
		t.Errorf("an enable the file says off: exit %d, refused %q", exit, refused)
	}
	if _, answered, _ := off.Command("servers", "list", "--on", "web"); answered != `{"servers":[]}`+"\n" {
		t.Errorf("the file says off, and the list says %s", answered)
	}
	on := web().Follows("Machinefile", true)
	if exit, _, refused := on.Command("servers", "disable", "--on", "web", "--yes"); exit != 2 || refused != "servers.declared: Machinefile: servers: on" {
		t.Errorf("a disable the file says on: exit %d, refused %q", exit, refused)
	}
	if _, answered, _ := on.Command("servers", "enable", "--on", "web", "--check", "db.invalid:5432", "--confirm", "web"); !strings.Contains(answered, `"server":true,"check":"db.invalid:5432"`) {
		t.Errorf("an enable the file says on kept no check: %s", answered)
	}
}
