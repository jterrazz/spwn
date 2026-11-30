package contract

import "spwn.sh/core/extension"

const (
	// value: the history the core keeps of the samples of a machine.
	Samples = "samples"
	// value: how many samples it keeps: a day of them, at one a minute.
	Kept = 1440
)

// value: one measure of a machine at work: when it was taken, and the share of its processors its load keeps busy,
// in percent. A machine with more to run than processors is over a hundred.
type Sample struct {
	At   string `json:"at"`
	Busy int    `json:"busy"`
}

// value: how hard a machine works: at its last sample, at its peak and on average over the samples kept, then the
// samples, the oldest first.
type Activity struct {
	Machine string   `json:"machine"`
	Now     int      `json:"now"`
	Peak    int      `json:"peak"`
	Mean    int      `json:"mean"`
	Samples []Sample `json:"samples"`
}

// value: how the program runs this extension: its section of the configuration, set by the file of the project or by
// `SPWN_ACTIVITY_EVERY` and `SPWN_ACTIVITY_OVERLOADED`.
type Configuration struct {
	Every      int `json:"every" default:"60" help:"the seconds between two samples of a machine"`
	Overloaded int `json:"overloaded" default:"90" help:"the percentage of its processors a machine keeps busy, three samples in a row, before it is said overloaded"`
}

type NoInput struct{}

var Read = extension.Declaration[NoInput, Activity]{
	Name:    "activity.show",
	Summary: "Read how hard a machine works: at its last sample, at its peak and on average, with the samples kept.",
	Example: "activity show dev",
	Errors:  []extension.Mode{Unreadable},
}

var Unreadable = extension.Mode{
	Code:   "activity.unreadable",
	Type:   extension.Failed,
	When:   "the samples kept of the machine could not be read",
	Repair: "run it again, and report it if it stays unread: what was kept is not what this build keeps",
}
