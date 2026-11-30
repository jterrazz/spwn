package contract

// value: one rule of a catalogue: its id, the letter of its family then its number in it, as `I-01`; its name in plain
// words; what it protects; and the check that refuses a tree crossing it, one line per crossing, nothing for a tree
// that keeps it.
type Rule[T any] struct {
	ID       string
	Name     string
	Protects string
	Check    func(T) []string
}

// value: a family of a catalogue: the letter the ids of its rules open with, and what its rules hold, in plain words.
type Family struct {
	Letter string
	Name   string
}

// value: what a rule says of one fixture: the crossing the fixture makes, and the whole report, line by line, in the
// order the check wrote it.
type Report struct {
	Breaks string
	Says   []string
}
