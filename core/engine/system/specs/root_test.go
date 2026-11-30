package specs_test

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"os"
	"slices"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"spwn.sh/core/engine/system"
	"spwn.sh/core/engine/system/contract"
	"spwn.sh/core/engine/system/specs/fake"
	"spwn.sh/core/kernel/failure"
)

func refusedAs(err error, mode failure.Mode) bool {
	var known *failure.Error
	return errors.As(err, &known) && known.Mode.Code == mode.Code
}

func admin(does string, run ...string) contract.Admin {
	return contract.Admin{Does: does, Command: contract.Command{Program: run[0], Args: run[1:]}}
}

func command(run ...string) contract.Command {
	return contract.Command{Program: run[0], Args: run[1:]}
}

// value: a guest's own run, which keeps every line it is given and answers each as done.
type guestRun struct{ ran [][]string }

func (g *guestRun) run(_ context.Context, argv []string) (contract.Ran, error) {
	g.ran = append(g.ran, argv)
	return contract.Ran{Output: "done"}, nil
}

// invariant: in a guest Spwn made, a run as root is its program and words behind `sudo -n --`, asking nothing first,
// and only a command the plan named.
func TestAGuestSpwnMadeRunsAsRootBySudoNAskingNothing(t *testing.T) {
	ctx := context.Background()
	guest := &guestRun{}
	authorized, err := system.Guest("dev", true, guest.run).Authorize(ctx, []contract.Admin{admin("install git", "apt-get", "install", "-y", "git")})
	if err != nil {
		t.Fatal(err)
	}
	if len(guest.ran) != 0 {
		t.Errorf("the authorization of a guest Spwn made ran %q", guest.ran)
	}
	ran, err := authorized.Run(ctx, command("apt-get", "install", "-y", "git"))
	if err != nil || ran.Output != "done" {
		t.Fatalf("got %+v, %v", ran, err)
	}
	if _, err := authorized.Run(ctx, command("apt-get", "remove", "-y", "git")); !refusedAs(err, contract.RootRefused) {
		t.Errorf("a command the plan did not name: %v", err)
	}
	if err := authorized.End(ctx); err != nil {
		t.Fatal(err)
	}
	if want := [][]string{{"sudo", "-n", "--", "apt-get", "install", "-y", "git"}}; !slices.EqualFunc(guest.ran, want, slices.Equal) {
		t.Errorf("ran %q, want %q", guest.ran, want)
	}
	if _, err := authorized.Run(ctx, command("apt-get", "install", "-y", "git")); !refusedAs(err, contract.RootRefused) || len(guest.ran) != 1 {
		t.Errorf("a run after the end: %v, ran %q", err, guest.ran)
	}
}

// invariant: a guest whose record does not say Spwn made it is refused, and nothing runs there.
func TestAGuestSpwnDidNotMakeIsRefusedAndNothingRuns(t *testing.T) {
	guest := &guestRun{}
	_, err := system.Guest("borrowed", false, guest.run).Authorize(context.Background(), []contract.Admin{admin("install git", "apt-get", "install", "git")})
	if !refusedAs(err, contract.NotMade) || err.Error() != "system.not-made: borrowed" {
		t.Errorf("got %v", err)
	}
	if len(guest.ran) != 0 {
		t.Errorf("a guest Spwn did not make ran %q", guest.ran)
	}
}

// value: a host whose sudo answers the authorization with given, the giving back with kept, and every other run as
// done; and the start of the child of a plan, served in this process over it, ended by the signals returned.
func host(given, kept int) (*fake.Runner, func(context.Context) (system.Child, error)) {
	mac := &fake.Runner{Programs: map[string]fake.Program{"/usr/bin/sudo": {Answers: func(command contract.Command) contract.Ran {
		switch {
		case slices.Contains(command.Args, "-v"):
			return contract.Ran{Exit: given}
		case slices.Equal(command.Args, []string{"-k"}):
			return contract.Ran{Exit: kept}
		}
		return contract.Ran{Output: "done"}
	}}}}
	return mac, func(context.Context) (system.Child, error) {
		toChild, fromEngine := io.Pipe()
		toEngine, fromChild := io.Pipe()
		served := make(chan error, 1)
		go func() {
			err := system.ServeRoot(context.Background(), mac, toChild, fromChild, nil)
			_ = fromChild.Close()
			_ = toChild.Close()
			served <- err
		}()
		return system.Child{In: fromEngine, Out: toEngine, Wait: func() error { return <-served }}, nil
	}
}

func lines(asked []contract.Command) []string {
	said := make([]string, len(asked))
	for i, command := range asked {
		said[i] = strings.Join(append([]string{command.Program}, command.Args...), " ")
	}
	return said
}

// invariant: on a host, a plan with two admin steps asks once, in its child, naming both and their exact commands
// before either runs, runs each behind `sudo -n --`, and gives the authorization back at its end.
func TestAHostPlanOfTwoAdminStepsAsksOnceAndGivesItBackAtItsEnd(t *testing.T) {
	ctx := context.Background()
	mac, child := host(0, 0)
	steps := []contract.Admin{admin("install git", "apt-get", "install", "git"), admin("fill 100% of the disk", "pmset", "-a", "disablesleep", "1 2")}
	authorized, err := system.HostOf(child, "/opt/spwn/ask").Authorize(ctx, steps)
	if err != nil {
		t.Fatal(err)
	}
	for _, step := range steps {
		if _, err := authorized.Run(ctx, step.Command); err != nil {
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
		`/usr/bin/sudo -A -p Spwn asks the rights of an administrator for this plan alone, to run install git (apt-get install git); fill 100%% of the disk (pmset -a disablesleep "1 2"). Password:  -v`,
		"/usr/bin/sudo -n -- apt-get install git",
		"/usr/bin/sudo -n -- pmset -a disablesleep 1 2",
		"/usr/bin/sudo -k",
	}
	if got := lines(mac.Asked()); !slices.Equal(got, want) {
		t.Errorf("ran\n %q\nwant\n %q", got, want)
	}
	if asked := mac.Asked()[0]; !slices.Equal(asked.Env, []string{"SUDO_ASKPASS=/opt/spwn/ask"}) {
		t.Errorf("the authorization was asked with %q", asked.Env)
	}
	if _, err := authorized.Run(ctx, steps[0].Command); !refusedAs(err, contract.RootRefused) || len(mac.Asked()) != 4 {
		t.Errorf("a run after the end: %v, ran %q", err, lines(mac.Asked()))
	}
}

// invariant: a program that opens with `-` is no name: the plan that names it is refused before anything is asked,
// on a host and in a guest.
func TestAProgramThatOpensWithADashIsRefusedBeforeAnythingIsAsked(t *testing.T) {
	ctx := context.Background()
	steps := []contract.Admin{admin("install git", "apt-get", "install", "git"), admin("edit the rules", "-e")}
	mac, child := host(0, 0)
	if _, err := system.HostOf(child, "/opt/spwn/ask").Authorize(ctx, steps); !refusedAs(err, contract.RootRefused) || len(mac.Asked()) != 0 {
		t.Errorf("on a host: %v, ran %q", err, lines(mac.Asked()))
	}
	guest := &guestRun{}
	if _, err := system.Guest("dev", true, guest.run).Authorize(ctx, steps); !refusedAs(err, contract.RootRefused) || len(guest.ran) != 0 {
		t.Errorf("in a guest: %v, ran %q", err, guest.ran)
	}
}

// invariant: an authorization the owner refuses runs no step, and its child gives back whatever was given; with no
// face that asks, no child is started and nothing is asked at all.
func TestARefusedAuthorizationRunsNoStep(t *testing.T) {
	ctx := context.Background()
	mac, child := host(1, 0)
	if _, err := system.HostOf(child, "/opt/spwn/ask").Authorize(ctx, []contract.Admin{admin("install git", "apt-get", "install", "git")}); !refusedAs(err, contract.RootRefused) {
		t.Errorf("got %v", err)
	}
	want := []string{"/usr/bin/sudo -A -p Spwn asks the rights of an administrator for this plan alone, to run install git (apt-get install git). Password:  -v", "/usr/bin/sudo -k"}
	if got := lines(mac.Asked()); !slices.Equal(got, want) {
		t.Errorf("ran %q, want %q", got, want)
	}
	started := false
	unasked := system.HostOf(func(context.Context) (system.Child, error) {
		started = true
		return system.Child{}, errors.New("started")
	}, "")
	if _, err := unasked.Authorize(ctx, []contract.Admin{admin("install git", "apt-get", "install", "git")}); !refusedAs(err, contract.RootRefused) || started {
		t.Errorf("with no face that asks: %v, a child started: %v", err, started)
	}
}

// invariant: an authorization that cannot be given back says so, in the words that tell the owner how.
func TestAnAuthorizationThatCannotBeGivenBackSaysSo(t *testing.T) {
	ctx := context.Background()
	_, child := host(0, 1)
	authorized, err := system.HostOf(child, "/opt/spwn/ask").Authorize(ctx, []contract.Admin{admin("install git", "apt-get", "install", "git")})
	if err != nil {
		t.Fatal(err)
	}
	if err := authorized.End(ctx); !refusedAs(err, contract.RootKept) {
		t.Errorf("got %v", err)
	}
}

// invariant: one plan holds root on a host at a time: a second waits for the first to end.
func TestOnePlanHoldsRootAtATime(t *testing.T) {
	ctx := context.Background()
	_, child := host(0, 0)
	steps := []contract.Admin{admin("install git", "apt-get", "install", "git")}
	first, err := system.HostOf(child, "/opt/spwn/ask").Authorize(ctx, steps)
	if err != nil {
		t.Fatal(err)
	}
	waited, cancel := context.WithTimeout(ctx, 50*time.Millisecond)
	defer cancel()
	if _, err := system.HostOf(child, "/opt/spwn/ask").Authorize(waited, steps); !refusedAs(err, contract.RootRefused) || !errors.Is(err, context.DeadlineExceeded) {
		t.Errorf("a second plan while the first holds root: %v", err)
	}
	if err := first.End(ctx); err != nil {
		t.Fatal(err)
	}
	second, err := system.HostOf(child, "/opt/spwn/ask").Authorize(ctx, steps)
	if err != nil {
		t.Fatalf("a second plan once the first ended: %v", err)
	}
	if err := second.End(ctx); err != nil {
		t.Fatal(err)
	}
}

// invariant: the child runs only the admin steps its plan named, word for word, whatever the engine writes to it.
func TestTheChildRunsOnlyTheStepsOfItsPlan(t *testing.T) {
	mac, _ := host(0, 0)
	written := `{"askpass":"/opt/spwn/ask","steps":[{"does":"install git","run":["apt-get","install","git"]}]}` + "\n" +
		`{"run":["rm","-rf","/"]}` + "\n" + `{"run":["apt-get","install","git"]}` + "\n"
	var answered strings.Builder
	if err := system.ServeRoot(context.Background(), mac, strings.NewReader(written), &answered, nil); err != nil {
		t.Fatal(err)
	}
	if want := "{}\n{\"refused\":true}\n{\"output\":\"done\"}\n"; answered.String() != want {
		t.Errorf("answered %q, want %q", answered.String(), want)
	}
	if got := lines(mac.Asked()); len(got) != 3 || got[1] != "/usr/bin/sudo -n -- apt-get install git" || got[2] != "/usr/bin/sudo -k" {
		t.Errorf("ran %q", got)
	}
}

// invariant: the engine holds its side of the pipe too: a command that is no admin step of the plan is refused before
// the child is asked, even of a child that would run anything.
func TestAHostRunsOnlyTheStepsOfItsPlan(t *testing.T) {
	ctx := context.Background()
	var written atomic.Int32
	yielding := func(context.Context) (system.Child, error) {
		toChild, fromEngine := io.Pipe()
		toEngine, fromChild := io.Pipe()
		done := make(chan error, 1)
		go func() {
			reads := json.NewDecoder(toChild)
			for {
				var line json.RawMessage
				if err := reads.Decode(&line); err != nil {
					_ = fromChild.Close()
					done <- nil
					return
				}
				written.Add(1)
				if _, err := io.WriteString(fromChild, "{}\n"); err != nil {
					done <- err
					return
				}
			}
		}()
		return system.Child{In: fromEngine, Out: toEngine, Wait: func() error { return <-done }}, nil
	}
	authorized, err := system.HostOf(yielding, "/opt/spwn/ask").Authorize(ctx, []contract.Admin{admin("install git", "apt-get", "install", "git")})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := authorized.Run(ctx, command("rm", "-rf", "/")); !refusedAs(err, contract.RootRefused) || written.Load() != 1 {
		t.Errorf("a command the plan did not name: %v, %d lines written to the child", err, written.Load())
	}
	if err := authorized.End(ctx); err != nil {
		t.Fatal(err)
	}
}

// invariant: a signal that ends the child of a plan gives the rights back before it exits.
func TestASignalGivesTheRightsBackBeforeTheChildExits(t *testing.T) {
	mac, _ := host(0, 0)
	toChild, fromEngine := io.Pipe()
	defer fromEngine.Close()
	signals := make(chan os.Signal, 1)
	ended := make(chan error, 1)
	go func() { ended <- system.ServeRoot(context.Background(), mac, toChild, io.Discard, signals) }()
	if err := json.NewEncoder(fromEngine).Encode(map[string]any{"askpass": "/opt/spwn/ask", "steps": []map[string]any{{"does": "install git", "run": []string{"apt-get", "install", "git"}}}}); err != nil {
		t.Fatal(err)
	}
	signals <- os.Interrupt
	if err := <-ended; !refusedAs(err, contract.Interrupted) {
		t.Errorf("got %v", err)
	}
	if got := lines(mac.Asked()); !slices.Contains(got, "/usr/bin/sudo -k") {
		t.Errorf("the rights were not given back: ran %q", got)
	}
}
