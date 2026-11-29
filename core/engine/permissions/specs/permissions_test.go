package specs_test

import (
	"testing"

	"spwn.sh/core/engine/permissions"
	"spwn.sh/core/engine/specs/extensiontest"
)

const (
	trusted  = `ObjC.import("ApplicationServices"); $.AXIsProcessTrusted()`
	captured = `ObjC.import("CoreGraphics"); $.CGPreflightScreenCaptureAccess()`
	disk     = `test -r "$HOME/Library/Application Support/com.apple.TCC/TCC.db" && echo true || echo false`
	pane     = "x-apple.systempreferences:com.apple.preference.security?Privacy_"
)

// value: a Mac that gives the screen recording alone, as a machine held in memory answers it.
func mac(name string) *extensiontest.Machine {
	return extensiontest.NewMachine(name, permissions.Compose()).
		Answer("Darwin\n", 0, "uname", "-s").
		Answer("false\n", 0, "osascript", "-l", "JavaScript", "-e", trusted).
		Answer("true\n", 0, "osascript", "-l", "JavaScript", "-e", captured).
		Answer("false\n", 0, "sh", "-c", disk).
		Answer("", 0, "open", pane+"Accessibility")
}

// invariant: every declared outcome of every call, once, through the command the core derives, on machines held in
// memory: a Mac that gives one permission of three, a Linux that asks for none, a machine that does not answer.
func TestEveryDeclaredOutcomeOfPermissions(t *testing.T) {
	linux := extensiontest.NewMachine("box", permissions.Compose()).Answer("Linux\n", 0, "uname", "-s")
	off := extensiontest.NewMachine("off", permissions.Compose()).Unplug()
	failed := "\n  the machine did not answer whether a permission is given, or did not open the place to give it\n  repair: check that the machine is running, then run it again\n"
	for _, c := range []struct {
		does   string
		on     *extensiontest.Machine
		args   []string
		exit   int
		stdout string
		stderr string
	}{
		{"the list: the reason, required or not, given or not", mac("dev"), []string{"permissions", "list", "dev", "--json"}, 0,
			`{"machine":"dev","permissions":[` +
				`{"name":"accessibility","reason":"to click and type in the apps of the machine for an agent","required":true,"granted":false},` +
				`{"name":"screen-recording","reason":"to show the screen of the machine in the window","required":false,"granted":true},` +
				`{"name":"full-disk-access","reason":"to read what the apps of the machine keep outside its projects","required":false,"granted":false}]}` + "\n", ""},
		{"a system that asks for no consent", linux, []string{"permissions", "list", "box", "--json"}, 0, `{"machine":"box","permissions":[]}` + "\n", ""},
		{"a machine that does not answer", off, []string{"permissions", "list", "off"}, 1, "", "error: permissions.machine-failed: off: the machine does not answer" + failed},
		{"asking opens the place where it is given", mac("dev"), []string{"permissions", "ask", "dev", "accessibility", "--json"}, 0,
			`{"machine":"dev","permission":"accessibility","says":"the settings of dev are open on Privacy & Security, Accessibility: give it there"}` + "\n", ""},
		{"asking for what is given already", mac("dev"), []string{"permissions", "ask", "dev", "screen-recording"}, 2, "",
			"error: permissions.already-granted: screen-recording\n  the machine gives this permission already\n  repair: nothing to do: `permissions list <machine>` shows it given\n"},
		{"asking for a permission that is none", mac("dev"), []string{"permissions", "ask", "dev", "microphone"}, 2, "",
			"error: permissions.no-permission: microphone\n  the program asks this machine for no permission of that name\n  repair: run `permissions list <machine>` to read the names\n"},
		{"asking where the settings do not open", mac("dev"), []string{"permissions", "ask", "dev", "full-disk-access"}, 1, "", "error: permissions.machine-failed: dev" + failed},
	} {
		exit, stdout, stderr := c.on.Command(c.args...)
		if exit != c.exit || stdout != c.stdout || stderr != c.stderr {
			t.Errorf("%s: exit %d\n stdout %q\n   want %q\n stderr %q\n   want %q", c.does, exit, stdout, c.stdout, stderr, c.stderr)
		}
	}
}

// invariant: asking gives nothing: the one command it runs opens the settings, after the machine was asked what it
// gives.
func TestAskingOpensTheSettingsAndGivesNothing(t *testing.T) {
	dev := mac("dev")
	if exit, _, stderr := dev.Command("permissions", "ask", "dev", "accessibility"); exit != 0 {
		t.Fatal(stderr)
	}
	if last := dev.Ran[len(dev.Ran)-1]; last != "open "+pane+"Accessibility" || len(dev.Ran) != 5 {
		t.Errorf("ran %q", dev.Ran)
	}
}

// invariant: the link to what a machine needs from its owner: the check the brick gives answers one finding per
// required permission that is not given, with the command that asks for it; one the program can do without is none,
// and a system that asks for no consent finds nothing.
func TestARequiredPermissionThatIsMissingNeedsTheOwner(t *testing.T) {
	linux := extensiontest.NewMachine("box", permissions.Compose()).Answer("Linux\n", 0, "uname", "-s")
	for _, check := range permissions.Compose().Checks {
		if found, err := check.Read(t.Context(), linux); err != nil || len(found) != 0 {
			t.Errorf("on a system that asks for no consent: %+v, %v", found, err)
		}
		found, err := check.Read(t.Context(), mac("dev"))
		if err != nil {
			t.Fatal(err)
		}
		if len(found) != 1 || found[0].Says != "the permission accessibility is not given: the program asks for it to click and type in the apps of the machine for an agent" || found[0].Repair != "run `permissions ask dev accessibility`, and give it in the settings it opens" {
			t.Errorf("on a Mac that gives the screen recording alone: %+v", found)
		}
	}
}

func TestTheBrickConformsToTheAPI(t *testing.T) {
	extensiontest.Conforms(t, permissions.Compose())
}
