package specs_test

import (
	"bytes"
	"context"
	"errors"
	"os"
	"slices"
	"testing"

	"spwn.sh/app"
	"spwn.sh/app/cli/application/command"
	"spwn.sh/app/cli/application/gateway"
	"spwn.sh/app/cli/infrastructure/outbound/data"
	"spwn.sh/app/cli/infrastructure/outbound/engine"
	"spwn.sh/app/cli/infrastructure/outbound/terminal"
	"spwn.sh/app/cli/presentation/presenter"
	"spwn.sh/core"
	"spwn.sh/core/kernel/call"
)

// value: what answers alone, and the words it was asked.
type alone struct{ asked [][]string }

func (a *alone) Ask(_ context.Context, words []string, each func(gateway.Answer)) error {
	a.asked = append(a.asked, words)
	each(gateway.Answer{Call: "memory.dump", Document: map[string]any{"rows": []any{}}})
	return nil
}

func declared(t *testing.T) (map[string]string, []string) {
	t.Helper()
	raw, err := os.ReadFile("../commands.yaml")
	if err != nil {
		t.Fatal(err)
	}
	composed, err := app.Over(core.World{}, app.Extensions...)
	if err != nil {
		t.Fatal(err)
	}
	excepted, closed, err := terminal.Commands(raw, composed.Bare)
	if err != nil {
		t.Fatal(err)
	}
	return excepted, closed
}

// invariant: the list of commands is what the command line reads of them: each exception names its call, a bare noun
// the call of its command declared `bare`, and the commands declared `closed` are the ones that answer with Spwn
// closed.
func TestTheListOfCommandsIsWhatTheCommandLineReads(t *testing.T) {
	excepted, closed := declared(t)
	if excepted["reset"] != "memory.reset" {
		t.Errorf("reset reaches %q", excepted["reset"])
	}
	if excepted["devices"] != "devices.list" || excepted["machines"] != "machines.list" {
		t.Errorf("a bare noun reaches %q and %q", excepted["devices"], excepted["machines"])
	}
	if !slices.Contains(closed, "memory dump") || slices.Contains(closed, "machines list") {
		t.Errorf("the closed commands are %v", closed)
	}
}

// invariant: each of the twenty-two commands declared `bare`, and the eight extensions that declare one, give their
// noun the call of their verb, every noun that `COMMANDS.md` writes with a verb in brackets.
func TestEveryBareNounIsTheCallOfItsCommand(t *testing.T) {
	excepted, _ := declared(t)
	bare := map[string]string{
		"configuration": "configuration.show", "preferences": "preferences.show", "extensions": "extensions.list",
		"needs": "needs.list", "permissions": "permissions.list", "journal": "journal.show", "devices": "devices.list",
		"library": "library.list", "sources": "sources.list", "machines": "machines.list", "machinefile": "machinefile.list",
		"plugins": "plugins.list", "settings": "settings.list", "images": "images.list", "vault": "vault.list",
		"agents": "agents.list", "skills": "skills.list", "teams": "teams.list", "sandboxes": "sandboxes.list",
		"projects": "projects.list", "workflows": "workflows.list", "studio": "studio.show",
		"storage": "storage.show", "ports": "ports.list", "accounts": "accounts.list", "activity": "activity.show",
		"awake": "awake.show", "automations": "automations.list", "servers": "servers.list", "bridge": "bridge.list",
	}
	if len(bare) != 30 {
		t.Fatalf("%d bare nouns are written here, 30 are declared", len(bare))
	}
	for noun, name := range bare {
		if excepted[noun] != name {
			t.Errorf("%s reaches %q, want %q", noun, excepted[noun], name)
		}
	}
}

// invariant: with the engine not there, only a command that names a call the program recalls reaches the memory: it
// is routed first by the declarations of every call, and any other command declared `closed`, `status` among them,
// says that Spwn is not open without the memory recalled, so without its lock taken.
func TestOnlyACallTheProgramRecallsTakesTheMemoryWithSpwnClosed(t *testing.T) {
	excepted, _ := declared(t)
	named := func(name string) call.Handler {
		return call.Bind(call.Declaration[struct{}, struct{}]{Name: name, Summary: "A call."}, func(context.Context, struct{}) (struct{}, error) { return struct{}{}, nil })
	}
	recalled := 0
	answering := engine.Alone{
		Name: "spwn-next", Excepted: excepted, Calls: []call.Handler{named("engine.status"), named("memory.dump"), named("engine.logs")}, Recalled: []string{"memory.dump"},
		Recall: func(context.Context) ([]call.Handler, func(), error) {
			recalled++
			return []call.Handler{named("memory.dump")}, func() {}, nil
		},
	}
	for _, c := range []struct {
		words    []string
		closed   bool
		recalled int
	}{
		{[]string{"status"}, true, 0},
		{[]string{"logs"}, true, 0},
		{[]string{"uninstall"}, true, 0},
		{[]string{"memory", "dump"}, false, 1},
	} {
		recalled = 0
		err := answering.Ask(context.Background(), c.words, func(gateway.Answer) {})
		if errors.Is(err, gateway.Closed) != c.closed || recalled != c.recalled {
			t.Errorf("%v: %v, the memory recalled %d times, want %d", c.words, err, recalled, c.recalled)
		}
	}
}

// invariant: with the engine not there, a command declared `closed` is answered by what answers alone, and any other
// says that Spwn is not open, never asking it.
func TestACommandDeclaredClosedIsAnsweredWithSpwnClosed(t *testing.T) {
	_, closed := declared(t)
	raw, err := os.ReadFile("../messages.yaml")
	if err != nil {
		t.Fatal(err)
	}
	said, err := terminal.Messages(raw, "spwn-next")
	if err != nil {
		t.Fatal(err)
	}
	for _, c := range []struct {
		args  []string
		exit  int
		asked bool
	}{
		{[]string{"memory", "dump", "--json"}, 0, true},
		{[]string{"memory", "dump", "--store", "probe.one"}, 0, true},
		{[]string{"machines", "list"}, 3, false},
		{[]string{"memory", "reset", "--confirm", "reset"}, 3, false},
	} {
		var out, errs bytes.Buffer
		asData := data.JSON{Out: &out}
		answered := &alone{}
		run := command.Run{
			Engine:  refusing{gateway.Closed},
			Drawn:   &terminal.Drawn{Out: &out, Err: &errs, Answers: terminal.Pipe, Refusals: terminal.Pipe, Present: presenter.Present, Data: asData, Said: said},
			Data:    asData,
			NotOpen: said["not-open"],
			Alone:   answered,
			Closed:  closed,
		}
		if exit := run.Do(context.Background(), c.args); exit != c.exit || (len(answered.asked) == 1) != c.asked {
			t.Errorf("%v: exit %d, want %d; asked alone %v; stderr %q", c.args, exit, c.exit, answered.asked, errs.String())
		}
	}
}
