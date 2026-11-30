package specs_test

import (
	"bytes"
	"context"
	"errors"
	"os"
	"strings"
	"testing"

	"spwn.sh/app/cli/application/command"
	"spwn.sh/app/cli/application/gateway"
	"spwn.sh/app/cli/infrastructure/outbound/data"
	"spwn.sh/app/cli/infrastructure/outbound/terminal"
	"spwn.sh/app/cli/presentation/presenter"
	"spwn.sh/core/kernel/failure"
	machinefile "spwn.sh/core/machine/machinefile/contract"
)

// value: an engine that answers every question with one error.
type refusing struct{ err error }

func (r refusing) Ask(context.Context, []string, func(gateway.Answer)) error { return r.err }

// value: what the command line prints for some words, with the engine given, for a reader of its streams.
func ran(t *testing.T, engine gateway.Engine, reader terminal.Reader, args ...string) (exit int, stdout, stderr string) {
	t.Helper()
	raw, err := os.ReadFile("../messages.yaml")
	if err != nil {
		t.Fatal(err)
	}
	said, err := terminal.Messages(raw, "spwn-next")
	if err != nil {
		t.Fatal(err)
	}
	var out, errs bytes.Buffer
	asData := data.JSON{Out: &out}
	run := command.Run{
		Engine:  engine,
		Drawn:   &terminal.Drawn{Out: &out, Err: &errs, Answers: reader, Refusals: reader, Present: presenter.Present, Data: asData, Said: said},
		Data:    asData,
		NotOpen: said["not-open"],
	}
	exit = run.Do(context.Background(), args)
	return exit, out.String(), errs.String()
}

// invariant: one refusal is said three ways and says the same thing: a person reads its sentence in red, then the
// repair, a pipe the same words with no escape, and `--json` the one error document with its code; each exits with
// the status of its type.
func TestARefusalIsSaidThreeWays(t *testing.T) {
	noFile := refusing{machinefile.NoFile.Of("absent.yaml")}
	follows := refusing{machinefile.FollowsAnother.Of("Machinefile")}
	closed := refusing{gateway.Closed}
	cases := []struct {
		does   string
		engine gateway.Engine
		reader terminal.Reader
		args   []string
		exit   int
		stdout string
		stderr string
	}{
		{"machinefile apply, its file absent, for a person", noFile, terminal.Person, []string{"machinefile", "apply", "--on", "dev", "--file", "absent.yaml", "--yes"}, 2, "",
			"\x1b[31mthe project holds no file of that name: absent.yaml\x1b[0m\n  repair: write the file, or name another with --file\n"},
		{"machinefile apply, its file absent, for a pipe", noFile, terminal.Pipe, []string{"machinefile", "apply", "--on", "dev", "--file", "absent.yaml", "--yes"}, 2, "",
			"the project holds no file of that name: absent.yaml\n  repair: write the file, or name another with --file\n"},
		{"machinefile apply, its file absent, as data", noFile, terminal.Pipe, []string{"machinefile", "apply", "--on", "dev", "--file", "absent.yaml", "--yes", "--json"}, 2,
			`{"error":{"code":"machinefile.no-file","type":"not-found","subject":"absent.yaml","when":"the project holds no file of that name","repair":"write the file, or name another with --file"}}` + "\n", ""},
		{"machinefile apply, on a machine that follows another file, for a person", follows, terminal.Person, []string{"machinefile", "apply", "--on", "dev", "--file", "other.yaml", "--yes"}, 2, "",
			"\x1b[31mthe machine follows another file, and only the file it follows is applied to it: Machinefile\x1b[0m\n  repair: apply the file it follows, or make it follow this one first with `spwn machinefile follow <file>`\n"},
		{"machinefile apply, on a machine that follows another file, for a pipe", follows, terminal.Pipe, []string{"machinefile", "apply", "--on", "dev", "--file", "other.yaml", "--yes"}, 2, "",
			"the machine follows another file, and only the file it follows is applied to it: Machinefile\n  repair: apply the file it follows, or make it follow this one first with `spwn machinefile follow <file>`\n"},
		{"machinefile apply, on a machine that follows another file, as data", follows, terminal.Pipe, []string{"machinefile", "apply", "--on", "dev", "--file", "other.yaml", "--yes", "--json"}, 2,
			`{"error":{"code":"machinefile.follows-another","type":"refused","subject":"Machinefile","when":"the machine follows another file, and only the file it follows is applied to it","repair":"apply the file it follows, or make it follow this one first with ` + "`spwn machinefile follow <file>`" + `"}}` + "\n", ""},
		{"Spwn is not open, for a person", closed, terminal.Person, []string{"machines", "list"}, 3, "", "\x1b[31mSpwn is not open. Open it: spwn-next open\x1b[0m\n"},
		{"Spwn is not open, for a pipe", closed, terminal.Pipe, []string{"machines", "list"}, 3, "", "Spwn is not open. Open it: spwn-next open\n"},
		{"Spwn is not open, as data", closed, terminal.Pipe, []string{"machines", "list", "--json"}, 3,
			`{"error":{"code":"not-open","type":"not-open","subject":"","when":"Spwn is not open. Open it: spwn-next open","repair":""}}` + "\n", ""},
	}
	for _, c := range cases {
		exit, stdout, stderr := ran(t, c.engine, c.reader, c.args...)
		if exit != c.exit || stdout != c.stdout || stderr != c.stderr {
			t.Errorf("%s:\n exit %d, want %d\n stdout %q\n   want %q\n stderr %q\n   want %q", c.does, exit, c.exit, stdout, c.stdout, stderr, c.stderr)
		}
	}
}

// value: a desktop app that cannot be started, for the words its tool wrote.
type unstarted struct{ says string }

func (u unstarted) Open(context.Context, bool) error { return errors.New(u.says) }

// invariant: the words the command line prints of a refusal are screened wherever they came from: a failure whose
// subject was written whole, and what refused to start the desktop app.
func TestARefusalPrintsNoSecretItWasHanded(t *testing.T) {
	token := "g" + "hp_" + strings.Repeat("A1b2C3d4E5", 4)
	whole := refusing{&failure.Error{Mode: machinefile.NoFile, Subject: "absent.yaml " + token}}
	for _, args := range [][]string{{"machinefile", "apply", "--on", "dev", "--yes"}, {"machinefile", "apply", "--on", "dev", "--yes", "--json"}} {
		_, stdout, stderr := ran(t, whole, terminal.Pipe, args...)
		if strings.Contains(stdout+stderr, token) || !strings.Contains(stdout+stderr, "absent.yaml withheld") {
			t.Errorf("%v: stdout %q, stderr %q", args, stdout, stderr)
		}
	}
	var out bytes.Buffer
	asData := data.JSON{Out: &out}
	run := command.Run{Name: "spwn-next", Desktop: unstarted{says: "the registry refused " + token}, Drawn: asData, Data: asData, NotOpened: gateway.Message{ID: "not-opened", Says: "Spwn could not be opened", Exit: 1}}
	if exit := run.Do(context.Background(), []string{"open", "--json"}); exit != 1 || strings.Contains(out.String(), token) || !strings.Contains(out.String(), `"cause":"the registry refused withheld"`) {
		t.Errorf("open: exit %d, %s", exit, out.String())
	}
}

// invariant: the word that leads a repair is a sentence of `messages.yaml`, never of the adapter: another word in
// the list is the word both forms say.
func TestTheWordOfARepairIsTheListOne(t *testing.T) {
	said := map[string]gateway.Message{"repair": {ID: "repair", Says: "fix"}}
	for reader, want := range map[terminal.Reader]string{terminal.Pipe: "it broke\n  fix: mend it\n", terminal.Person: "\x1b[31mit broke\x1b[0m\n  fix: mend it\n"} {
		var errs bytes.Buffer
		(&terminal.Drawn{Err: &errs, Refusals: reader, Said: said}).Refuse(gateway.Refusal{When: "it broke", Repair: "mend it"})
		if errs.String() != want {
			t.Errorf("reader %v: %q, want %q", reader, errs.String(), want)
		}
	}
}
