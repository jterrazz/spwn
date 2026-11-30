package replaced_test

import (
	"testing"

	"spwn.sh/core/machine/machine"
)

// invariant: the released Spwn owns the effect of a serve of the tailnet and of a stop or removal of a job under its
// labels, by any form of the label; reading them, and this program's own label, are not its.
func TestTheReleasedSpwnOwnsItsServesAndItsJobs(t *testing.T) {
	for _, c := range []struct {
		command []string
		owns    bool
	}{
		{[]string{"tailscale", "serve", "--bg", "8080"}, true},
		{[]string{"/Applications/Tailscale.app/Contents/MacOS/tailscale", "funnel", "--bg", "443"}, true},
		{[]string{"tailscale", "status", "--json"}, false},
		{[]string{"launchctl", "bootout", "gui/501/com.jterrazz.station.engine"}, true},
		{[]string{"/bin/launchctl", "unload", "Library/LaunchAgents/com.jterrazz.station.engine.plist"}, true},
		{[]string{"launchctl", "remove", "com.jterrazz.spwn.engine"}, true},
		{[]string{"launchctl", "bootout", "gui/501/com.jterrazz.spwn.next"}, false},
		{[]string{"launchctl", "bootout", "gui/501/sh.example.job"}, false},
		{[]string{"launchctl", "print", "gui/501/com.jterrazz.station.engine"}, false},
		{nil, false},
	} {
		if owns := machine.ReleasedOwns(c.command); owns != c.owns {
			t.Errorf("%q: owned %v, want %v", c.command, owns, c.owns)
		}
	}
}
