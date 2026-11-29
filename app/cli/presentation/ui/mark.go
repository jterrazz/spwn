package ui

// value: the mark before a cell, one of four: as it should be, worse than it should be, not there, broken. Empty is
// no mark. The glyph is the adapter's, which draws none for a pipe.
type Mark string

const (
	Fine     Mark = "fine"
	Degraded Mark = "degraded"
	Absent   Mark = "absent"
	Broken   Mark = "broken"
)
