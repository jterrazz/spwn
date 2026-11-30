package contracttest

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"testing"

	"spwn.sh/core/engine/system/contract"
	"spwn.sh/core/engine/system/specs/fake"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/secret"
)

// value: the programs a suite installs, by the folder and the name they are found at, relative to the place the
// opener answers.
type Installed map[string]fake.Program

// invariant: every adapter of Runner passes this suite, the fake included: it is what licenses the fake to stand
// for the computer in every other proof. open installs the programs under a place of its own, an absolute folder,
// and answers the runner and that place.
func Runner(t *testing.T, open func(t *testing.T, installed Installed) (contract.Runner, string)) {
	ctx := context.Background()
	installed := Installed{
		"first/greets":      {Says: "hello\n"},
		"second/greets":     {Says: "the second\n"},
		"first/fails":       {Says: "up\n", Fails: "no\n", Exits: 3},
		"first/floods":      {Floods: true},
		"first/talks":       {Says: strings.Repeat("a", 64)},
		"first/interrupted": {Interrupted: true},
		"first/echoes":      {Echoes: "HOME"},
		"first/given":       {Echoes: "GIVEN"},
		"first/reads":       {Reads: true},
	}
	run := func(t *testing.T, command contract.Command) (contract.Ran, error) {
		runner, place := open(t, installed)
		command.Env = append(command.Env, "PATH="+place+"/first:"+place+"/second")
		return runner.Run(ctx, command)
	}

	t.Run("a program that ran and failed is an answer, with its exit status and both its streams", func(t *testing.T) {
		ran, err := run(t, contract.Command{Program: "fails"})
		if err != nil || ran != (contract.Ran{Output: "up\n", Errors: "no\n", Exit: 3}) {
			t.Errorf("got %+v, %v", ran, err)
		}
	})
	t.Run("a bare name is found on the path the command is given, in its order", func(t *testing.T) {
		ran, err := run(t, contract.Command{Program: "greets"})
		if err != nil || ran.Output != "hello\n" {
			t.Errorf("got %+v, %v", ran, err)
		}
	})
	t.Run("a program is found by its absolute path whatever the path says", func(t *testing.T) {
		runner, place := open(t, installed)
		ran, err := runner.Run(ctx, contract.Command{Program: place + "/second/greets", Env: []string{"PATH=/nowhere"}})
		if err != nil || ran.Output != "the second\n" {
			t.Errorf("got %+v, %v", ran, err)
		}
	})
	t.Run("a program on no path it is given is not run", func(t *testing.T) {
		runner, _ := open(t, installed)
		for _, command := range []contract.Command{
			{Program: "greets"},
			{Program: "greets", Env: []string{"PATH=first"}},
			{Program: "first/greets", Env: []string{"PATH=/"}},
			{Program: "missing", Env: []string{"PATH=/nowhere"}},
		} {
			if _, err := runner.Run(ctx, command); !is(err, contract.NoProgram) {
				t.Errorf("%+v: got %v", command, err)
			}
		}
	})
	t.Run("a child is given its environment alone", func(t *testing.T) {
		if ran, err := run(t, contract.Command{Program: "echoes"}); err != nil || ran.Output != "unset" {
			t.Errorf("got %+v, %v", ran, err)
		}
		if ran, err := run(t, contract.Command{Program: "given", Env: []string{"GIVEN=it"}}); err != nil || ran.Output != "it" {
			t.Errorf("got %+v, %v", ran, err)
		}
	})
	t.Run("a program reads its input alone, and nothing when it is given none", func(t *testing.T) {
		told := secret.Hold("told", []byte("a value told"))
		if ran, err := run(t, contract.Command{Program: "reads", Input: told}); err != nil || ran.Output != "a value told" {
			t.Errorf("got %+v, %v", ran, err)
		}
		if ran, err := run(t, contract.Command{Program: "reads"}); err != nil || ran.Output != "" {
			t.Errorf("with no input: got %+v, %v", ran, err)
		}
		if shown := fmt.Sprintf("%v %+v %#v", contract.Command{Program: "reads", Input: told}, contract.Command{Input: told}, contract.Command{Input: told}); strings.Contains(shown, "a value told") {
			t.Errorf("a command printed shows its input: %s", shown)
		}
	})
	t.Run("a program that says more than its bound is ended, and says why in its code", func(t *testing.T) {
		if _, err := run(t, contract.Command{Program: "floods", Most: 4096}); !is(err, contract.TooLoud) {
			t.Errorf("got %v", err)
		}
		if _, err := run(t, contract.Command{Program: "talks", Most: 63}); !is(err, contract.TooLoud) {
			t.Errorf("got %v", err)
		}
		if ran, err := run(t, contract.Command{Program: "talks", Most: 64}); err != nil || len(ran.Output) != 64 {
			t.Errorf("at its bound: got %d bytes, %v", len(ran.Output), err)
		}
	})
	t.Run("a program a Ctrl-C ended is an interruption, before any context is cancelled", func(t *testing.T) {
		if _, err := run(t, contract.Command{Program: "interrupted"}); !is(err, contract.Interrupted) {
			t.Errorf("got %v", err)
		}
	})
	t.Run("a command whose context is already done is an interruption", func(t *testing.T) {
		runner, place := open(t, installed)
		done, cancel := context.WithCancel(ctx)
		cancel()
		if _, err := runner.Run(done, contract.Command{Program: "greets", Env: []string{"PATH=" + place + "/first"}}); !is(err, contract.Interrupted) {
			t.Errorf("got %v", err)
		}
	})
}

func is(err error, mode failure.Mode) bool {
	var known *failure.Error
	return errors.As(err, &known) && known.Mode.Code == mode.Code
}
