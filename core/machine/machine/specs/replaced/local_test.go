package replaced_test

import (
	"context"
	"slices"
	"strings"
	"testing"

	system "spwn.sh/core/engine/system/contract"
	systemfake "spwn.sh/core/engine/system/specs/fake"
	"spwn.sh/core/extension"
	"spwn.sh/core/machine/machine/internal/domain"
	"spwn.sh/core/machine/machine/internal/infrastructure/replaced"
	mac "spwn.sh/core/machine/machine/specs/replaced"
	"spwn.sh/specs/systems"
)

// value: the released Spwn of this Mac, whose own programs are answered by the models of a Mac, found on the owner's
// path as `ssh` is.
func thisMac(world *mac.Released) (replaced.Local, *systemfake.Runner) {
	runner := world.Runner()
	machine := systems.MacOS().Boot(nil)
	for _, program := range machine.System.Capabilities {
		runner.Programs["/usr/bin/"+program] = systemfake.Program{Answers: func(command system.Command) system.Ran {
			answer, err := machine.Run(append([]string{program}, command.Args...), "")
			if err != nil {
				return system.Ran{Errors: err.Error(), Exit: 70}
			}
			return system.Ran{Output: answer.Stdout, Errors: answer.Stderr, Exit: answer.Exit}
		}}
	}
	return replaced.Local{Host: &replaced.Host{Runner: runner, Installs: world.Installs(), Home: mac.Home, Env: mac.Owner}}, runner
}

// invariant: this Mac is listed first, running, before the machines the released Spwn runs on it, in the order of
// their names.
func TestThisMacIsListedFirstAndAlwaysRunning(t *testing.T) {
	host, _ := thisMac(&mac.Released{Agent: true, Listed: []mac.Listed{{Name: "zeta", State: "running"}, {Name: "alpha", State: "stopped"}}})
	fleet, err := host.Machines(context.Background())
	want := []domain.Machine{{Name: extension.ThisMac, State: domain.Running}, {Name: "alpha", State: domain.Stopped}, {Name: "zeta", State: domain.Running}}
	if err != nil || !slices.Equal(fleet, want) {
		t.Errorf("got %+v, %v", fleet, err)
	}
}

// invariant: a command on this Mac runs through the door as it was given, with the owner's environment and no login,
// and is answered by the programs of the Mac; a machine of the fleet is still logged into.
func TestThisMacIsReadByTheDoorWithNoLogin(t *testing.T) {
	ctx := context.Background()
	host, runner := thisMac(&mac.Released{Agent: true, Listed: []mac.Listed{{Name: "zeta", State: "running"}}})
	output, exit, err := host.Run(ctx, extension.ThisMac, []string{"sysctl", "-n", "hw.ncpu"})
	if err != nil || output != "8\n" || exit != 0 {
		t.Errorf("this Mac: got %q, %d, %v", output, exit, err)
	}
	if _, _, err := host.Run(ctx, "zeta", []string{"uname"}); err != nil {
		t.Errorf("zeta: %v", err)
	}
	var programs []string
	for _, asked := range runner.Asked() {
		programs = append(programs, asked.Program+" "+strings.Join(asked.Args, " "))
	}
	want := []string{"sysctl -n hw.ncpu", "ssh -o BatchMode=yes -o StrictHostKeyChecking=yes -o ControlMaster=no -o ConnectTimeout=5 zeta -- 'uname'"}
	if !slices.Equal(programs, want) {
		t.Errorf("asked %q, want %q", programs, want)
	}
	if first := runner.Asked()[0]; !slices.Equal(first.Env, mac.Owner) {
		t.Errorf("this Mac was run with %v", first.Env)
	}
}

// invariant: a program this Mac does not have is an error of the door, never a silent exit.
func TestAProgramThisMacDoesNotHaveIsAnError(t *testing.T) {
	host, _ := thisMac(&mac.Released{Agent: true})
	if _, _, err := host.Run(context.Background(), extension.ThisMac, []string{"nproc"}); err == nil {
		t.Error("nproc ran on a Mac that has none")
	}
}
