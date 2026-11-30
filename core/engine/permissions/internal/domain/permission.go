package domain

import "slices"

// value: how a permission stands, one word of four. A state is what a read returned or nothing: there is no fifth
// word, and the zero value is none of the four, so it reads as not read.
type State string

const (
	// value: the system said it gives it.
	Granted State = "granted"
	// value: the system said it does not give it, once it was asked.
	Missing State = "missing"
	// value: the system said it was never asked for it, so asking still shows the owner its question.
	NotAsked State = "not-asked"
	// value: nothing read it: no read of it was made, or the read could not tell.
	NotRead State = "not-read"
)

// value: who can tell the engine how a permission stands. macOS says a consent only to the process it charges, and
// for some to no process before it asks, so the engine reads none of the program's by itself.
type Reader string

const (
	// value: the window of Spwn Next, the app macOS charges with it, tells the engine.
	ReadByWindow Reader = "window"
	// value: macOS says it to no process before the owner is asked: any read of it would ask.
	ReadByNoOne Reader = "no-one"
)

// value: one consent the program asks of the Mac it runs on: its name as the Permissions page shows it and `ask`
// takes it, why, whether a part of the work stops without it, who can read it, and the place of the settings where
// its owner gives it.
type Permission struct {
	Name     string
	Reason   string
	Required bool
	Reader   Reader
	// value: the pane of System Settings that holds it, as `open` takes it.
	Pane string
	// value: that pane, in the words the settings show.
	Place string
}

// value: what the program asks of the Mac it runs on, the rows of the Permissions page in the order it draws them.
// Each is given to Spwn Next, the app the engine runs inside. What a plugin needs in its machine is the other list,
// the words of the plugin's manifest, and no word is in both.
var Program = []Permission{
	{
		Name: "Local Network", Reason: "Spwn reaches the VMs it runs on this Mac and your Macs nearby.", Required: true,
		Reader: ReadByNoOne, Pane: "x-apple.systempreferences:com.apple.preference.security?Privacy_LocalNetwork", Place: "Privacy & Security, Local Network",
	},
	{
		Name: "Open at login", Reason: "Spwn opens when you log in, in the menu bar.",
		Reader: ReadByWindow, Pane: "x-apple.systempreferences:com.apple.LoginItems-Settings.extension", Place: "General, Login Items",
	},
	{
		Name: "Notifications", Reason: "Spwn tells you when a long act ends or needs you.",
		Reader: ReadByWindow, Pane: "x-apple.systempreferences:com.apple.Notifications-Settings.extension", Place: "Notifications",
	},
	{
		Name: "Touch ID", Reason: "Touch ID confirms each password or key that leaves this Mac.",
		Reader: ReadByWindow, Pane: "x-apple.systempreferences:com.apple.Touch-ID-Settings.extension", Place: "Touch ID & Password",
	},
}

// invariant: a state is one of the four words, and anything else, the empty word included, is not read: no path
// leads from an unknown to granted.
func Said(state State) State {
	if slices.Contains([]State{Granted, Missing, NotAsked, NotRead}, state) {
		return state
	}
	return NotRead
}

// invariant: why a permission reads as not read, in one sentence, so no reader takes it for given or for missing.
func Unread(p Permission) string {
	if p.Reader == ReadByNoOne {
		return "macOS says it to no app before it asks you, so nothing reads it: give it in " + p.Place
	}
	return "the window of Spwn Next reads it, and has told the engine nothing yet"
}

// invariant: the label of the button that asks for a permission, as the Permissions page draws it: none once it is
// granted, `Ask` while macOS never asked, and `Open System Settings` for every other state, since macOS asks no
// question twice and an unread one may be either.
func Asks(state State) string {
	switch state {
	case Granted:
		return ""
	case NotAsked:
		return "Ask"
	default:
		return "Open System Settings"
	}
}

// value: a permission of the program by its name, or none.
func Named(name string) (Permission, bool) {
	i := slices.IndexFunc(Program, func(p Permission) bool { return p.Name == name })
	if i < 0 {
		return Permission{}, false
	}
	return Program[i], true
}
