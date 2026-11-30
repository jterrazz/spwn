package contract

import "spwn.sh/core/extension"

const (
	// value: the history the core keeps of the samples of a machine.
	Samples = "samples"
	// value: how many samples it keeps: a day of them, at one a minute.
	Kept = 1440
)

// value: the spans a reading covers, counted back from the newest sample: six minutes, an hour, a day.
var Spans = []string{"6m", "1h", "24h"}

// value: a size in bytes: what is used of a whole.
type Size struct {
	Used  int64 `json:"used"`
	Total int64 `json:"total"`
}

// value: one measure of a machine at work: when it was taken; the system that answered; the share of its processors
// its load keeps busy, in percent, over a hundred for a machine with more to run than processors; its memory used; the
// disk its root is on. A machine that could not be read leaves a gap, which says why and holds no number.
type Sample struct {
	At     string `json:"at"`
	System string `json:"system,omitempty"`
	Busy   *int   `json:"busy,omitempty"`
	Memory *Size  `json:"memory,omitempty"`
	Disk   *Size  `json:"disk,omitempty"`
	Unread string `json:"unread,omitempty"`
}

// value: what a reading covers: one of the spans, six minutes when none is given.
type Shown struct {
	Span string `json:"span,omitempty" call:"flag" help:"the span read back from the newest sample: 6m, 1h or 24h"`
}

// value: how hard a machine works over the span: its system, how busy it was at its last sample read, at its peak and
// on average, its memory and its disk at that sample; then the samples of the span, the oldest first, gaps included.
// With no sample read, there is no figure, never a zero.
type Activity struct {
	Machine string   `json:"machine"`
	Span    string   `json:"span"`
	System  string   `json:"system,omitempty"`
	Now     *int     `json:"now,omitempty"`
	Peak    *int     `json:"peak,omitempty"`
	Mean    *int     `json:"mean,omitempty"`
	Memory  *Size    `json:"memory,omitempty"`
	Disk    *Size    `json:"disk,omitempty"`
	Samples []Sample `json:"samples"`
}

// value: how the program runs this extension: its section of the configuration, set by the file of the project or by
// `SPWN_ACTIVITY_EVERY` and `SPWN_ACTIVITY_OVERLOADED`.
type Configuration struct {
	Every      int `json:"every" default:"60" help:"the seconds between two samples of a machine"`
	Overloaded int `json:"overloaded" default:"90" help:"the percentage of its processors a machine keeps busy, three samples in a row, before it is said overloaded"`
}

var Read = extension.Declaration[Shown, Activity]{
	Name:    "activity.show",
	Summary: "Read how hard a machine works over a span of its samples: how busy it is, its memory and its disk, with the samples.",
	Example: "activity show dev --span 1h",
	Errors:  []extension.Mode{Unreadable, UnknownSpan},
}

var (
	Unreadable = extension.Mode{
		Code:   "activity.unreadable",
		Type:   extension.Failed,
		When:   "the samples kept of the machine could not be read",
		Repair: "run it again, and report it if it stays unread: what was kept is not what this build keeps",
	}
	UnknownSpan = extension.Mode{
		Code:   "activity.unknown-span",
		Type:   extension.Refused,
		When:   "the span asked is none of 6m, 1h and 24h",
		Repair: "ask one of 6m, 1h and 24h",
	}
)
