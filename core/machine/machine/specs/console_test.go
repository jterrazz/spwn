package specs_test

import (
	"context"
	"math/rand/v2"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/record"
	"spwn.sh/core/kernel/secret"
	guests "spwn.sh/core/machine/hypervisor/contract"
	hypervisorfake "spwn.sh/core/machine/hypervisor/specs/fake"
	"spwn.sh/core/machine/machine"
	"spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machine/internal/domain"
	"spwn.sh/core/machine/machine/specs/fake"
)

// invariant: the console of a machine the engine made is what its hypervisor read of its last run, its own lines
// then the hypervisor's; a guest made by hand is no machine, and its console is never read.
func TestTheConsoleOfAMachineIsItsLastRunThenWhatRanIt(t *testing.T) {
	ctx := context.Background()
	technology := hypervisorfake.New(guests.Guest{Name: "dev"}, guests.Guest{Name: "byhand"}).
		Wrote("dev", "kernel up\nlogin: ready\n", "tart run: the guest powered off\n").
		Wrote("byhand", "mine\n", "")
	shelf := record.InProcess()
	keep(t, shelf, "dev", "linux")
	host := owned(technology, shelf)
	lines, err := host.Console(ctx, "dev", 0)
	if want := []string{"kernel up", "login: ready", "tart run: the guest powered off"}; err != nil || !slices.Equal(lines, want) {
		t.Errorf("Console(dev) = %q, %v; want %q", lines, err, want)
	}
	if lines, err := host.Console(ctx, "byhand", 0); code(err) != string(contract.NoMachine.Code) || lines != nil {
		t.Errorf("Console of a guest made by hand = %q, %v; want %s", lines, err, contract.NoMachine.Code)
	}
	if asked := technology.Asked(); len(asked) != 0 {
		t.Errorf("a read of a console asked the hypervisor %v; want nothing done", asked)
	}
}

// value: one secret as the property writes it on a console: its family, the words it is written in, and the part of
// them that must never cross.
type written struct {
	family, words, plain string
}

const alnum = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"

func drawn(r *rand.Rand, from string, n int) string {
	b := make([]byte, n)
	for i := range b {
		b[i] = from[r.IntN(len(from))]
	}
	return string(b)
}

// value: one secret of each family the screen withholds, as core/kernel/command's property of a failure draws them;
// every issuer prefix is built by join, so no file of the repository holds a string read as a token.
func onTheConsole(r *rand.Rand) []written {
	password := drawn(r, alnum, 10) + "Q9x"
	issued := []written{
		{family: "GitHub", plain: "g" + "hp_" + drawn(r, alnum, 36)},
		{family: "GitHub fine-grained", plain: "github" + "_pat_" + drawn(r, alnum, 40)},
		{family: "Anthropic", plain: "sk-" + "ant-api03-" + drawn(r, alnum, 40)},
		{family: "Slack", plain: "xo" + "xb-" + drawn(r, "0123456789", 12) + "-" + drawn(r, alnum, 24)},
		{family: "AWS", plain: "AK" + "IA" + drawn(r, "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789", 16)},
		{family: "a JWT", plain: "eyJ" + drawn(r, alnum, 20) + "." + drawn(r, alnum, 30) + "." + drawn(r, alnum, 20)},
		{family: "a mixed run", plain: "A" + drawn(r, alnum, 29+r.IntN(30)) + "z7"},
	}
	for i := range issued {
		issued[i].words = "cloud-init: token " + issued[i].plain + " written"
	}
	return append(issued,
		written{family: "a URL's password", words: "git clone https://bot:" + password + "@git.example/o/r", plain: password},
		written{family: "an Authorization header", words: "curl: Authorization: Bearer " + password, plain: password},
		written{family: "a query named for a token", words: "GET /hook?id=4&access_token=" + password + " 401", plain: password},
	)
}

// invariant: S4-13's property of the boundary, held by the console: whatever secret a guest or what ran it wrote on
// its console, of every family the screen knows, no byte of it crosses `machines.logs`, neither in what a face is
// handed nor in what it refuses; the lines around it cross whole. The secrets are drawn anew each round.
func TestNoSecretAConsoleHoldsCrossesItsRead(t *testing.T) {
	r := rand.New(rand.NewPCG(2026, 1130))
	var drawnSecrets []written
	for range 40 {
		drawnSecrets = append(drawnSecrets, onTheConsole(r)...)
	}
	for _, s := range drawnSecrets {
		host := fake.New(domain.Machine{Name: "dev", State: domain.Stopped})
		host.Consoles = map[string][]string{"dev": {"boot", s.words, "login: ready"}}
		exit, answered, refused := command.Program{Name: "spwn", Calls: machine.Over(host, nil).Calls}.Told(context.Background(), []string{"machines", "logs", "dev"})
		if exit != 0 || strings.Contains(answered+refused, s.plain) {
			t.Fatalf("%s: machines.logs exit %d carries the secret: %q %q", s.family, exit, answered, refused)
		}
		if !strings.Contains(answered, secret.Marker) || !strings.HasPrefix(answered, `{"name":"dev","lines":["boot",`) || !strings.HasSuffix(answered, `,"login: ready"]}`+"\n") {
			t.Fatalf("%s: the console did not cross whole with the secret withheld: %q", s.family, answered)
		}
	}
}
