package specs_test

import (
	"context"
	"strings"
	"testing"

	"spwn.sh/core/engine/system"
	"spwn.sh/core/engine/system/contract"
)

// invariant: on a real Mac, a command confined runs, and a script it runs that calls osascript or sudo by itself,
// through `sh -c`, is refused by the kernel before either starts, so neither draws a dialog nor asks a password; so is
// one that would hand work to a program outside the sandbox through launchctl or open.
func TestAConfinedScriptCannotStartOsascriptNorSudo(t *testing.T) {
	ctx := context.Background()
	env := []string{"PATH=/usr/bin:/bin"}
	run := func(script string) contract.Ran {
		t.Helper()
		argv := system.Confined([]string{"sh", "-c", script})
		ran, err := system.Programs().Run(ctx, contract.Command{Program: argv[0], Args: argv[1:], Env: env})
		if err != nil {
			t.Fatalf("%s: %v", script, err)
		}
		return ran
	}
	if ran := run("echo confined"); ran.Exit != 0 || ran.Output != "confined\n" {
		t.Errorf("a plain script confined: %+v", ran)
	}
	for _, script := range []string{"osascript -e 'return 1'", "/usr/bin/sudo -n true", "sh -c \"osascript -e 'return 1'\"", "launchctl list", "/usr/bin/open"} {
		if ran := run(script); ran.Exit == 0 || !strings.Contains(ran.Errors, "Operation not permitted") {
			t.Errorf("%s confined: %+v", script, ran)
		}
	}
}
