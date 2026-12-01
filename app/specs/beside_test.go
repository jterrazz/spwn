package specs_test

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"spwn.sh/app"
	"spwn.sh/core"
	"spwn.sh/core/engine/engine/specs/fake"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/command"
	mac "spwn.sh/core/machine/machine/specs/replaced"
)

// value: a program of This Mac for the proof below, which writes the line it was asked in the file `asked` of its
// folder before it answers as the script says.
func recorder(t *testing.T, folder, name, script string) {
	t.Helper()
	body := "#!/bin/sh\necho \"" + name + " $*\" >> '" + filepath.Join(folder, "asked") + "'\n" + script
	if err := os.WriteFile(filepath.Join(folder, name), []byte(body), 0o755); err != nil {
		t.Fatal(err)
	}
}

// invariant: beside the released Spwn, the program acts on nothing the released Spwn runs, whatever is typed: its
// jobs, handed by the adapter that reads its machines, are listed as Spwn's own and refused, in any case and by any
// label they open, before `launchctl` is asked anything; and the ports of This Mac and of every machine it runs, whose
// tables of Tailscale are its own, are refused to a share, an unshare and a switch of scheme before any Tailscale is
// asked anything.
func TestThisMacActsOnNothingTheReleasedSpwnRuns(t *testing.T) {
	home := t.TempDir()
	guest := filepath.Join(t.TempDir(), "asked")
	released := mac.Programs(t, home, map[string]string{"dev": "running"}, map[string]string{
		"tailscale": "echo \"tailscale $*\" >> '" + guest + "'\ncase \"$*\" in 'serve status --json') echo '{}' ;; *serve*--bg*) echo 'https://dev.example.ts.net:3000/' ;; esac\n",
	})
	recorder(t, released, "launchctl", "[ \"$1\" = list ] && printf 'PID\\tStatus\\tLabel\\n41\\t0\\t%s\\n-\\t0\\tcom.example.sync\\n' '"+mac.Engine+"'\n")
	recorder(t, released, "id", "echo 501\n")
	jobs := filepath.Join(home, "Library", "LaunchAgents")
	if err := os.MkdirAll(jobs, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(jobs, mac.Engine+".plist"), []byte("<plist/>\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	recorder(t, released, "tailscale", "exit 0\n")
	source := fake.Configuration{Variables: map[string]string{"PATH": released + ":/usr/bin:/bin", "HOME": home}}
	composed, err := core.Over(source, &fake.Clock{At: time.Unix(0, 0), Step: time.Minute}, core.World{Project: t.TempDir(), Computer: core.AMac}, app.Extensions...)
	if err != nil {
		t.Fatal(err)
	}
	memory := t.TempDir()
	t.Chdir(memory)
	folder, err := os.Open(memory)
	if err != nil {
		t.Fatal(err)
	}
	defer folder.Close()
	closed, err := composed.Remember(context.Background(), int(folder.Fd()))
	if err != nil {
		t.Fatal(err)
	}
	defer closed()
	program := command.Program{Name: "spwn", Calls: composed.Calls}
	told := func(args ...string) (int, string, string) {
		exit, answered, refused := program.Told(context.Background(), args)
		return int(exit), answered, refused
	}
	asked := func() string {
		said, _ := os.ReadFile(filepath.Join(released, "asked"))
		return string(said)
	}
	if exit, answered, refused := told("automations", "list", "--on", extension.ThisMac, "--all"); exit != 0 || !strings.Contains(answered, `{"label":"`+mac.Engine+`","group":"spwn",`) {
		t.Errorf("the list: exit %d, answered %q, refused %q", exit, answered, refused)
	}
	before := asked()
	for _, label := range []string{mac.Engine, mac.Bundled, mac.Claimed, strings.ToUpper(mac.Engine), mac.Engine + ".", "com.jterrazz.spwn.next"} {
		exit, answered, refused := told("automations", "remove", "--on", extension.ThisMac, label, "--confirm", label)
		if exit != 2 || answered != "" || refused != "extension.released: automations.remove" || asked() != before {
			t.Errorf("the job %s: exit %d, answered %q, refused %q, want extension.released, asked %q after %q", label, exit, answered, refused, asked(), before)
		}
	}
	if _, err := os.Lstat(filepath.Join(jobs, mac.Engine+".plist")); err != nil {
		t.Errorf("the released engine's file is gone: %v", err)
	}
	for _, machine := range []string{extension.ThisMac, "dev"} {
		for _, args := range [][]string{
			{"ports", "share", "3000", "--on", machine},
			{"ports", "share", "3000", "--on", machine, "--to", "public", "--confirm", "public"},
			{"ports", "unshare", "3000", "--on", machine},
			{"ports", "https", "off", "--on", machine},
		} {
			if exit, answered, refused := told(args...); exit != 2 || answered != "" || (refused != "ports.released: "+machine && refused != "extension.released: ports."+args[1]) {
				t.Errorf("%s: exit %d, answered %q, refused %q", strings.Join(args, " "), exit, answered, refused)
			}
		}
	}
	if strings.Contains(asked(), "tailscale") {
		t.Errorf("Tailscale of This Mac was asked: %q", asked())
	}
	if said, err := os.ReadFile(guest); err == nil {
		t.Errorf("Tailscale of dev, a machine the released Spwn runs, was asked %q", said)
	}
}

// invariant: while no plan with an admin step can run on This Mac, the engine has no ticket of sudo to give back, and
// hands its start nothing to run for it: no `sudo -k` touches the owner's tickets each time Spwn Next opens.
func TestTheEngineRunsNoSudoWhileNoPlanRunsOnThisMac(t *testing.T) {
	if !core.RootOnThisMac && app.ForgetRoot != nil {
		t.Error("no plan with an admin step runs on This Mac, and the engine still gives the rights back at its start")
	}
}
