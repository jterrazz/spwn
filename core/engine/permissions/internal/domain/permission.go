package domain

import "strings"

// value: one consent as the program knows it: why it asks, whether it cannot do without it, the command that
// answers whether the machine gives it, and the command that opens the place where its owner gives it.
type Permission struct {
	Name     string
	Reason   string
	Required bool
	Probe    []string
	Ask      []string
	// value: the place the owner is sent to, in the words the system shows.
	Place string
}

const privacy = "x-apple.systempreferences:com.apple.preference.security?Privacy_"

// value: what the program asks of macOS, in the order it asks. A consent is given by the owner of the machine, in
// the settings of its system: the program reads whether it is given, and opens the place.
var macOS = []Permission{
	{
		Name: "accessibility", Reason: "to click and type in the apps of the machine for an agent", Required: true,
		Probe: []string{"osascript", "-l", "JavaScript", "-e", `ObjC.import("ApplicationServices"); $.AXIsProcessTrusted()`},
		Ask:   []string{"open", privacy + "Accessibility"}, Place: "Privacy & Security, Accessibility",
	},
	{
		Name: "screen-recording", Reason: "to show the screen of the machine in the window", Required: false,
		Probe: []string{"osascript", "-l", "JavaScript", "-e", `ObjC.import("CoreGraphics"); $.CGPreflightScreenCaptureAccess()`},
		Ask:   []string{"open", privacy + "ScreenCapture"}, Place: "Privacy & Security, Screen Recording",
	},
	{
		Name: "full-disk-access", Reason: "to read what the apps of the machine keep outside its projects", Required: false,
		Probe: []string{"sh", "-c", `test -r "$HOME/Library/Application Support/com.apple.TCC/TCC.db" && echo true || echo false`},
		Ask:   []string{"open", privacy + "AllFiles"}, Place: "Privacy & Security, Full Disk Access",
	},
}

// invariant: the permissions depend on the system alone, said as the machine names itself: macOS asks for consents,
// and a system that asks for none owes none.
func Asked(system string) []Permission {
	if strings.TrimSpace(system) == "Darwin" {
		return macOS
	}
	return nil
}

// invariant: a permission is given only when the machine says so in one word; anything else, silence included, is
// not given.
func Granted(answer string) bool {
	return strings.TrimSpace(answer) == "true"
}

// invariant: only a required permission that is not given needs the owner; one the program can do without is
// listed, and asks nothing.
func NeedsYou(p Permission, granted bool) bool {
	return p.Required && !granted
}
