package domain

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"slices"

	"spwn.sh/core/plugin"
)

// value: the identity of what an install ran: the digest of the plugin's app as the Library gives it, every method
// and every need. A record keeps it, and an app whose digest is no longer its record's has changed at its source.
func Source(app plugin.App) string {
	read, _ := json.Marshal(app)
	sum := sha256.Sum256(read)
	return "sha256:" + hex.EncodeToString(sum[:])
}

// invariant: an install taken again over its own record, once the owner named its plugin again, keeps every name of
// both and all either added: what the first added stays the install's to take back.
func Again(record, begun Record) Record {
	again := Record{Plugin: record.Plugin, Names: slices.Clone(record.Names), Added: slices.Clone(record.Added)}
	for _, name := range begun.Names {
		if !slices.Contains(again.Names, name) {
			again.Names = append(again.Names, name)
		}
	}
	for _, name := range begun.Added {
		if !slices.Contains(again.Added, name) {
			again.Added = append(again.Added, name)
		}
	}
	return again
}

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
