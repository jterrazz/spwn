package specs_test

import (
	"context"
	"errors"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/engine/system"
	"spwn.sh/core/engine/system/contract"
	"spwn.sh/core/engine/system/specs/fake"
	"spwn.sh/core/kernel/failure"
)

func refusedAs(err error, mode failure.Mode) bool {
	var known *failure.Error
	return errors.As(err, &known) && known.Mode.Code == mode.Code
}

// value: a guest's own run, which keeps every line it is given and answers each as done.
type guestRun struct{ ran [][]string }

func (g *guestRun) run(_ context.Context, argv []string) (contract.Ran, error) {
	g.ran = append(g.ran, argv)
	return contract.Ran{Output: "done"}, nil
}

// invariant: in a guest Spwn made, a run as root is its program and words behind `sudo -n`, asking nothing first.
func TestAGuestSpwnMadeRunsAsRootBySudoNAskingNothing(t *testing.T) {
	ctx := context.Background()
	guest := &guestRun{}
	authorized, err := system.Guest("dev", true, guest.run).Authorize(ctx, []string{"install git"})
	if err != nil {
		t.Fatal(err)
	}
	if len(guest.ran) != 0 {
		t.Errorf("the authorization of a guest Spwn made ran %q", guest.ran)
	}
	ran, err := authorized.Run(ctx, contract.Command{Program: "apt-get", Args: []string{"install", "-y", "git"}})
	if err != nil || ran.Output != "done" {
		t.Fatalf("got %+v, %v", ran, err)
	}
	if err := authorized.End(ctx); err != nil {
		t.Fatal(err)
	}
	if want := [][]string{{"sudo", "-n", "apt-get", "install", "-y", "git"}}; !slices.EqualFunc(guest.ran, want, slices.Equal) {
		t.Errorf("ran %q, want %q", guest.ran, want)
	}
	if _, err := authorized.Run(ctx, contract.Command{Program: "reboot"}); !refusedAs(err, contract.RootRefused) || len(guest.ran) != 1 {
		t.Errorf("a run after the end: %v, ran %q", err, guest.ran)
	}
}

// invariant: a guest whose record does not say Spwn made it is refused, and nothing runs there.
func TestAGuestSpwnDidNotMakeIsRefusedAndNothingRuns(t *testing.T) {
	guest := &guestRun{}
	_, err := system.Guest("borrowed", false, guest.run).Authorize(context.Background(), []string{"install git"})
	if !refusedAs(err, contract.NotMade) || err.Error() != "system.not-made: borrowed" {
		t.Errorf("got %v", err)
	}
	if len(guest.ran) != 0 {
		t.Errorf("a guest Spwn did not make ran %q", guest.ran)
	}
}

// value: a host whose sudo answers the authorization with given, and every other run as done.
func host(given int) *fake.Runner {
	return &fake.Runner{Programs: map[string]fake.Program{"/usr/bin/sudo": {Answers: func(command contract.Command) contract.Ran {
		if slices.Contains(command.Args, "-v") {
			return contract.Ran{Exit: given}
		}
		return contract.Ran{Output: "done"}
	}}}}
}

func lines(asked []contract.Command) []string {
	said := make([]string, len(asked))
	for i, command := range asked {
		said[i] = strings.Join(append([]string{command.Program}, command.Args...), " ")
	}
	return said
}

// invariant: on a host, a plan with two admin steps asks once, naming both before either runs, runs each behind
// `sudo -n`, and gives the authorization back at its end.
func TestAHostPlanOfTwoAdminStepsAsksOnceAndGivesItBackAtItsEnd(t *testing.T) {
	ctx := context.Background()
	mac := host(0)
	authorized, err := system.Host(mac, "/opt/spwn/ask").Authorize(ctx, []string{"install git", "fill 100% of the disk"})
	if err != nil {
		t.Fatal(err)
	}
	for _, step := range [][]string{{"apt-get", "install", "git"}, {"pmset", "-a", "disablesleep", "1"}} {
		if _, err := authorized.Run(ctx, contract.Command{Program: step[0], Args: step[1:]}); err != nil {
			t.Fatal(err)
		}
	}
	if err := authorized.End(ctx); err != nil {
		t.Fatal(err)
	}
	if err := authorized.End(ctx); err != nil {
		t.Fatal(err)
	}
	want := []string{
		"/usr/bin/sudo -A -p Spwn asks the rights of an administrator for this plan alone, to install git; fill 100%% of the disk. Password:  -v",
		"/usr/bin/sudo -n apt-get install git",
		"/usr/bin/sudo -n pmset -a disablesleep 1",
		"/usr/bin/sudo -k",
	}
	if got := lines(mac.Asked()); !slices.Equal(got, want) {
		t.Errorf("ran\n %q\nwant\n %q", got, want)
	}
	if asked := mac.Asked()[0]; !slices.Equal(asked.Env, []string{"SUDO_ASKPASS=/opt/spwn/ask"}) {
		t.Errorf("the authorization was asked with %q", asked.Env)
	}
	if _, err := authorized.Run(ctx, contract.Command{Program: "reboot"}); !refusedAs(err, contract.RootRefused) || len(mac.Asked()) != 4 {
		t.Errorf("a run after the end: %v, ran %q", err, lines(mac.Asked()))
	}
}

// invariant: an authorization the owner refuses runs no step, and gives back whatever was given; with no face that
// asks, nothing is asked at all.
func TestARefusedAuthorizationRunsNoStep(t *testing.T) {
	ctx := context.Background()
	mac := host(1)
	if _, err := system.Host(mac, "/opt/spwn/ask").Authorize(ctx, []string{"install git"}); !refusedAs(err, contract.RootRefused) {
		t.Errorf("got %v", err)
	}
	want := []string{"/usr/bin/sudo -A -p Spwn asks the rights of an administrator for this plan alone, to install git. Password:  -v", "/usr/bin/sudo -k"}
	if got := lines(mac.Asked()); !slices.Equal(got, want) {
		t.Errorf("ran %q, want %q", got, want)
	}
	unasked := host(0)
	if _, err := system.Host(unasked, "").Authorize(ctx, []string{"install git"}); !refusedAs(err, contract.RootRefused) || len(unasked.Asked()) != 0 {
		t.Errorf("with no face that asks: %v, ran %q", err, lines(unasked.Asked()))
	}
}

// invariant: an authorization that cannot be given back says so, in the words that tell the owner how.
func TestAnAuthorizationThatCannotBeGivenBackSaysSo(t *testing.T) {
	ctx := context.Background()
	mac := &fake.Runner{Programs: map[string]fake.Program{"/usr/bin/sudo": {Answers: func(command contract.Command) contract.Ran {
		if slices.Contains(command.Args, "-k") {
			return contract.Ran{Exit: 1}
		}
		return contract.Ran{}
	}}}}
	authorized, err := system.Host(mac, "/opt/spwn/ask").Authorize(ctx, []string{"install git"})
	if err != nil {
		t.Fatal(err)
	}
	if err := authorized.End(ctx); !refusedAs(err, contract.RootKept) {
		t.Errorf("got %v", err)
	}
}
