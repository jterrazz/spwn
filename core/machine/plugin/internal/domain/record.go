package domain

import (
	"slices"
)

// value: what one install of a plugin's app holds on a machine, written whole before its manager runs: every name its
// method asks of the manager, and those of them the machine did not hold before, which are the only ones a removal
// may take.
type Record struct {
	Plugin string
	Names  []string
	Added  []string
}

// invariant: a record is begun from what the machine held as the install is planned: a name it held already, the
// owner's or another app's, is never one the install added.
func Begin(plugin string, names []string, held func(name string) bool) Record {
	record := Record{Plugin: plugin, Names: slices.Clone(names), Added: []string{}}
	for _, name := range names {
		if !held(name) {
			record.Added = append(record.Added, name)
		}
	}
	return record
}

// invariant: after its manager ran, a record is kept unless the run failed whole without being interrupted, which
// added nothing; a run cut short, by a signal or by its context, may have added any of its names, and keeps the record
// of all it may have added.
func Settled(failed, interrupted bool) bool {
	return !failed || interrupted
}

// invariant: a removal takes only what the record's install added, and of that none that another record still holds,
// whatever it added.
func Removal(record Record, others []Record) []string {
	removed := []string{}
	for _, name := range record.Added {
		if !slices.ContainsFunc(others, func(other Record) bool {
			return other.Plugin != record.Plugin && slices.Contains(other.Names, name)
		}) {
			removed = append(removed, name)
		}
	}
	return removed
}
