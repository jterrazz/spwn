package ui

// value: how much a cell matters, by a name of the tones of `messages.yaml`; the adapter that knows who reads turns
// it into a colour, or into nothing. Empty is said plainly.
type Tone string

const (
	OK     Tone = "ok"
	Warn   Tone = "warn"
	Error  Tone = "error"
	Muted  Tone = "muted"
	Strong Tone = "strong"
	Accent Tone = "accent"
)
