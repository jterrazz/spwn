package specs_test

import (
	"context"
	"os"
	"strings"
	"testing"
	"time"

	"spwn.sh/core/engine/engine"
	"spwn.sh/core/engine/engine/specs/fake"
	"spwn.sh/core/engine/host"
	"spwn.sh/core/kernel/command"
)

// value: the engine composed over two machines, `dev` and `build`, with a clock that moves a minute at each read.
func using(t *testing.T) func(args ...string) (int, string, string) {
	t.Helper()
	spaces := engine.Spaces{Fleet: func(engine.Reach) engine.Fleet {
		return engine.Fleet{Find: func(_ context.Context, name string) error {
			if name == "off" {
				return host.Unreachable.Of(name)
			}
			if name != "dev" && name != "build" {
				return host.NoMachine.Of(name)
			}
			return nil
		}}
	}}
	clock := &fake.Clock{At: time.Date(2026, 11, 30, 14, 2, 0, 0, time.UTC), Step: time.Minute}
	core, err := engine.Over(fake.Configuration{Variables: map[string]string{"HOME": t.TempDir()}}, clock, engine.World{Project: t.TempDir()}, spaces)
	if err != nil {
		t.Fatal(err)
	}
	folder := t.TempDir()
	t.Chdir(folder)
	held, err := os.Open(folder)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = held.Close() })
	closed, err := core.Remember(context.Background(), int(held.Fd()))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = closed() })
	return func(args ...string) (int, string, string) {
		exit, answered, refused := command.Program{Name: "spwn", Calls: core.Calls}.Told(context.Background(), args)
		return int(exit), strings.TrimSpace(answered), refused
	}
}

// invariant: each terminal keeps its own machine: bare, `use` says the one it chose, none at first; a machine is
// chosen once the machines find it, and `-` goes back to the one before, This Mac at the first choice.
func TestEachTerminalUsesTheMachineItChose(t *testing.T) {
	run := using(t)
	for _, c := range []struct {
		args     []string
		exit     int
		answered string
		refused  string
	}{
		{[]string{"use", "--terminal", "a"}, 0, `{"terminal":"a","machine":"","before":"","since":""}`, ""},
		{[]string{"use", "dev", "--terminal", "a"}, 0, `{"terminal":"a","machine":"dev","before":"This Mac","since":"2026-11-30T14:02:00Z"}`, ""},
		{[]string{"use", "build", "--terminal", "a"}, 0, `{"terminal":"a","machine":"build","before":"dev","since":"2026-11-30T14:03:00Z"}`, ""},
		{[]string{"use", "--terminal", "b"}, 0, `{"terminal":"b","machine":"","before":"","since":""}`, ""},
		{[]string{"use", "-", "--terminal", "a"}, 0, `{"terminal":"a","machine":"dev","before":"build","since":"2026-11-30T14:04:00Z"}`, ""},
		{[]string{"use", "--terminal", "a"}, 0, `{"terminal":"a","machine":"dev","before":"build","since":"2026-11-30T14:04:00Z"}`, ""},
		{[]string{"use", "This Mac", "--terminal", "a"}, 0, `{"terminal":"a","machine":"This Mac","before":"dev","since":"2026-11-30T14:05:00Z"}`, ""},
	} {
		if exit, answered, refused := run(c.args...); exit != c.exit || answered != c.answered || refused != c.refused {
			t.Errorf("%v: exit %d, answered %s, refused %q", c.args, exit, answered, refused)
		}
	}
}

// invariant: a terminal with no name, a `-` with nothing before and a machine the machines do not find are each
// refused, a machine that does not answer fails, and each leaves the choice as it was.
func TestAChoiceThatCannotBeKeptIsRefused(t *testing.T) {
	run := using(t)
	for _, c := range []struct {
		args    []string
		exit    int
		refused string
	}{
		{[]string{"use", "dev"}, 2, "engine.no-terminal"},
		{[]string{"use", "-", "--terminal", "a"}, 2, "engine.none-before: a"},
		{[]string{"use", "gone", "--terminal", "a"}, 2, "extension.no-machine: gone"},
		{[]string{"use", "off", "--terminal", "a"}, 1, "extension.machine-unreachable: off"},
	} {
		if exit, _, refused := run(c.args...); exit != c.exit || !strings.HasPrefix(refused, c.refused) {
			t.Errorf("%v: exit %d, refused %q", c.args, exit, refused)
		}
	}
	if _, answered, _ := run("use", "--terminal", "a"); answered != `{"terminal":"a","machine":"","before":"","since":""}` {
		t.Errorf("a refusal chose %s", answered)
	}
}
