package catalog_test

import (
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
)

// value: every effect of the built-in catalog whose writes no witness sees,
// with how it writes: a child process the machine's files never carry, or
// files of its own port.
var unwitnessed = map[catalog.EffectKind]string{
	catalog.EffectAuthorizedKeys:            "the authorized_keys of an account and its record, through its own files",
	catalog.EffectMacOSDefaults:             "nothing: no Applier writes it yet",
	catalog.ProcGitIdentity.Kind():          "git config --global, a child process: the git configuration its package declares",
	catalog.Procedure("git-signing").Kind(): "git config --global, a child process: the git configuration",
	catalog.ProcGitHubLogin.Kind():          "gh, a child process: the hosts file its package declares",
	catalog.ProcSSHKey.Kind():               "the Mac's own commands and files, on a real Mac alone",
	catalog.ProcSpotlight.Kind():            "the Mac's own commands, child processes",
	catalog.ProcDNS.Kind():                  "the Mac's own commands, child processes",
	catalog.ProcDockReset.Kind():            "defaults and the Dock, child processes",
	catalog.ProcDockSpacer.Kind():           "defaults and the Dock, child processes",
	catalog.ProcAutologin.Kind():            "the Mac's own commands and files, on a real Mac alone",
	catalog.ProcRestartAfterPowerCut.Kind(): "the Mac's own commands, child processes",
	catalog.ProcNeverSleeps.Kind():          "Machines' own state, no file of the owner's",
	catalog.ProcLockAfterLogin.Kind():       "the Mac's own commands and files, on a real Mac alone",
	catalog.ProcSshd.Kind():                 "the Mac's own commands, child processes",
	catalog.ProcBackupExclusions.Kind():     "the Mac's own commands, child processes",
	catalog.ProcTailscaleCLI.Kind():         "a script in the user's bin, on a real Mac alone: its adapter's own test holds it to its declared file",
}

func TestEverySettingNoWitnessSeesIsNamedWithHowItWrites(t *testing.T) {
	c, err := catalog.Builtin()
	if err != nil {
		t.Fatal(err)
	}

	for _, it := range c.Settings {
		if kind := it.Effect.Kind(); !catalog.Witnessed(kind) && unwitnessed[kind] == "" {
			t.Errorf("%s writes by %s, which no witness sees and no line of unwitnessed names", it.Name, kind)
		}
	}
	for kind := range unwitnessed {
		if catalog.Witnessed(kind) {
			t.Errorf("unwitnessed names %s, which a witness sees", kind)
		}
	}
}
