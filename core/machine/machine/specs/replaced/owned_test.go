package replaced_test

import (
	"testing"

	"spwn.sh/core/machine/machine"
)

// invariant: the released Spwn owns the effect of a write of the serve table of the tailnet and of a stop, a start, a
// load or a removal of a job under its labels, by any form of the label and of the program's name, and through
// `env`, `sudo` or a shell's `-c`; a bootout of a whole domain, and a load or an unload of a whole folder or domain of
// jobs, take its jobs too. Reading them, the Ports read among them, and this program's own label, are not its.
func TestTheReleasedSpwnOwnsItsServesAndItsJobs(t *testing.T) {
	for _, c := range []struct {
		command []string
		owns    bool
	}{
		{[]string{"tailscale", "serve", "--bg", "8080"}, true},
		{[]string{"/Applications/Tailscale.app/Contents/MacOS/Tailscale", "funnel", "--bg", "443"}, true},
		{[]string{"/Applications/Tailscale.app/Contents/MacOS/Tailscale", "serve", "reset"}, true},
		{[]string{"TAILSCALE", "serve", "off"}, true},
		{[]string{"tailscale", "serve", "status", "--json"}, false},
		{[]string{"tailscale", "funnel", "status"}, false},
		{[]string{"tailscale", "status", "--json"}, false},
		{[]string{"env", "TS_DEBUG=1", "tailscale", "serve", "--bg", "8080"}, true},
		{[]string{"sudo", "-n", "tailscale", "funnel", "443"}, true},
		{[]string{"sh", "-c", "tailscale serve --bg 8080"}, true},
		{[]string{"/bin/zsh", "-c", "launchctl bootout gui/501/com.jterrazz.station.engine"}, true},
		{[]string{"sh", "-c", "tailscale serve status --json"}, false},
		{[]string{"launchctl", "bootout", "gui/501/com.jterrazz.station.engine"}, true},
		{[]string{"launchctl", "bootout", "gui/501"}, true},
		{[]string{"launchctl", "bootout", "user/501"}, true},
		{[]string{"launchctl", "bootout", "gui/501/"}, true},
		{[]string{"launchctl", "unload", "/Users/owner/Library/LaunchAgents"}, true},
		{[]string{"launchctl", "unload", "-w", "Library/LaunchAgents/"}, true},
		{[]string{"launchctl", "load", "~/Library/LaunchAgents"}, true},
		{[]string{"launchctl", "unload", "-D", "user"}, true},
		{[]string{"launchctl", "load", "Library/LaunchAgents/sh.example.job.plist"}, false},
		{[]string{"/bin/launchctl", "unload", "Library/LaunchAgents/com.jterrazz.station.engine.plist"}, true},
		{[]string{"launchctl", "remove", "com.jterrazz.spwn.engine"}, true},
		{[]string{"launchctl", "kickstart", "-k", "gui/501/COM.JTERRAZZ.STATION.ENGINE"}, true},
		{[]string{"launchctl", "bootstrap", "gui/501", "Library/LaunchAgents/com.jterrazz.spwn.engine.plist"}, true},
		{[]string{"launchctl", "load", "-w", "Library/LaunchAgents/ai.jterrazz.lock-after-login.plist"}, true},
		{[]string{"Launchctl", "stop", "com.jterrazz.station.engine"}, true},
		{[]string{"launchctl", "bootout", "gui/501/com.jterrazz.spwn.next"}, false},
		{[]string{"launchctl", "bootout", "gui/501/sh.example.job"}, false},
		{[]string{"launchctl", "print", "gui/501/com.jterrazz.station.engine"}, false},
		{[]string{"launchctl", "list"}, false},
		{nil, false},
	} {
		if owns := machine.ReleasedOwns(c.command); owns != c.owns {
			t.Errorf("%q: owned %v, want %v", c.command, owns, c.owns)
		}
	}
}
