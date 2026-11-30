package specs_test

import (
	"bytes"
	"context"
	"slices"
	"strings"
	"testing"

	"spwn.sh/app/cli/application/command"
	"spwn.sh/app/cli/application/gateway"
	"spwn.sh/app/cli/infrastructure/outbound/data"
	"spwn.sh/app/cli/infrastructure/outbound/terminal"
	"spwn.sh/app/cli/presentation/presenter"
	"spwn.sh/core/engine/link"
	"spwn.sh/core/kernel/call"
	machines "spwn.sh/core/machine/machine/contract"
)

// value: an engine that answers `machines.ssh` and `machines.exec` for `build`, refuses `loose` as unpinned, or is
// closed; every words it was asked.
type reaching struct {
	closed bool
	asked  *[][]string
}

func (r reaching) Ask(_ context.Context, words []string, each func(gateway.Answer)) error {
	*r.asked = append(*r.asked, words)
	switch {
	case r.closed:
		return gateway.Closed
	case words[2] == "loose":
		return machines.Unpinned.Of("loose")
	}
	if words[1] == "unlock" {
		each(gateway.Answer{Call: "machines.unlock", Document: machines.Unlocking{Mac: "mini", Address: "192.168.1.20", Known: "/state/ssh/mini.preboot"}})
		return nil
	}
	each(gateway.Answer{Call: "machines." + words[1], Document: machines.Reached{Machine: "build", Address: "192.168.64.9", Config: "/state/ssh/config"}})
	return nil
}

func reachedRun(t *testing.T, person seat, engine gateway.Engine, args ...string) (int, string, string) {
	t.Helper()
	said := sayings(t)
	var out, errs bytes.Buffer
	asData := data.JSON{Out: &out}
	answer := func(context.Context, machines.MachineInput) (machines.Reached, error) { return machines.Reached{}, nil }
	execute := func(context.Context, machines.ExecInput) (machines.Reached, error) { return machines.Reached{}, nil }
	unlock := func(context.Context, machines.MacInput) (machines.Unlocking, error) { return machines.Unlocking{}, nil }
	run := command.Run{
		Name:          "spwn-next",
		Engine:        engine,
		Drawn:         &terminal.Drawn{Out: &out, Err: &errs, Answers: terminal.Pipe, Refusals: terminal.Pipe, Present: presenter.Present, Data: asData, Said: said},
		Data:          asData,
		NotOpen:       said["not-open"],
		Named:         func([]string) (string, bool) { return "", false },
		Seat:          person,
		NeedsTerminal: said["needs-terminal"],
		SSH:           "/usr/bin/ssh",
		Reaches:       []call.Meta{call.Bind(machines.SSH, answer).Meta(), call.Bind(machines.Exec, execute).Meta(), call.Bind(machines.Unlock, unlock).Meta()},
	}
	exit := run.Do(context.Background(), args)
	return exit, out.String(), errs.String()
}

// invariant: `machines ssh` and `machines exec` run the owner's ssh on Spwn's own configuration alone, `-t` for a
// session and `-T` for a command, and exit with what ssh exited with, which is the command's; a command reaches the
// machine as its words, each quoted whole, so none is read as two nor as a command of this Mac.
func TestMachinesSSHAndExecExitWithWhatSshExitedWith(t *testing.T) {
	words := []string{"sh", "-c", "exit 7", "a b", "$(id)", "it's", ""}
	line, err := link.Quoted(words)
	if err != nil {
		t.Fatal(err)
	}
	for _, c := range []struct {
		args    []string
		person  bool
		session string
	}{
		{[]string{"machines", "ssh", "build"}, true, "/usr/bin/ssh -F|/state/ssh/config|-t|build"},
		{append([]string{"machines", "exec", "build", "--"}, words...), false, "/usr/bin/ssh -F|/state/ssh/config|-T|build|--|" + line},
		{[]string{"machines", "unlock", "mini"}, true, "/usr/bin/ssh -F|none|-o|PreferredAuthentications=password|-o|PubkeyAuthentication=no|-o|IdentityAgent=none|-o|StrictHostKeyChecking=accept-new|-o|UserKnownHostsFile=/state/ssh/mini.preboot|-o|GlobalKnownHostsFile=none|-o|UpdateHostKeys=no|--|192.168.1.20"},
	} {
		asked, ran := [][]string{}, []string{}
		person := seat{here: c.person, exits: 7, asked: &[]string{}, edited: &ran}
		exit, out, errs := reachedRun(t, person, reaching{asked: &asked}, c.args...)
		if exit != 7 || out != "" || errs != "" {
			t.Errorf("%s: exit %d, out %q, errs %q; want 7 and nothing printed", strings.Join(c.args[:2], " "), exit, out, errs)
		}
		if !slices.Equal(ran, []string{c.session}) || len(asked) != 1 || !slices.Equal(asked[0], c.args) {
			t.Errorf("%s: ran %q after asking %q; want %q after asking %q", strings.Join(c.args[:2], " "), ran, asked, c.session, c.args)
		}
	}
}

// invariant: a refusal is said before ssh runs: `machines ssh` with no person at the terminal is refused before the
// engine is asked, exit 2; Spwn closed is exit 3; a refusal of the engine is its own, and nothing runs.
func TestMachinesSSHAndExecSayARefusalBeforeSshRuns(t *testing.T) {
	for _, c := range []struct {
		args   []string
		person bool
		closed bool
		exit   int
		asked  int
		says   string
	}{
		{[]string{"machines", "ssh", "build"}, false, false, 2, 0, "needs a person"},
		{[]string{"machines", "unlock", "mini"}, false, false, 2, 0, "needs a person"},
		{[]string{"machines", "ssh", "build"}, true, true, 3, 1, "Spwn is not open"},
		{[]string{"machines", "exec", "build", "--", "true"}, false, true, 3, 1, "Spwn is not open"},
		{[]string{"machines", "exec", "loose", "--", "true"}, false, false, 2, 1, "loose"},
	} {
		asked, ran := [][]string{}, []string{}
		person := seat{here: c.person, asked: &[]string{}, edited: &ran}
		exit, out, errs := reachedRun(t, person, reaching{closed: c.closed, asked: &asked}, c.args...)
		if exit != c.exit || out != "" || !strings.Contains(errs, c.says) || len(asked) != c.asked || len(ran) != 0 {
			t.Errorf("%s, person %v, closed %v: exit %d, out %q, errs %q, asked %d, ran %q; want exit %d, %q said, asked %d, nothing run", strings.Join(c.args, " "), c.person, c.closed, exit, out, errs, len(asked), ran, c.exit, c.says, c.asked)
		}
	}
}
