package page

import (
	"fmt"
	"slices"
)

// value: the layout a page is drawn in, one of six: what holds its blocks, and in which order a face places them.
type Pattern string

const (
	// value: a notice, a row of tiles, then sections: the overview of a space, and a domain read as figures.
	Dashboard Pattern = "dashboard"
	// value: a notice, then one table: a list of things of one noun.
	Listing Pattern = "table"
	// value: one thing, with its state and its commands at its head: a machine, an agent, a plugin.
	Object Pattern = "object"
	// value: cards to pick from: what a store offers.
	Gallery Pattern = "gallery"
	// value: an outline, then what is read: a file of the owner, a page of a wiki.
	Prose Pattern = "document"
	// value: sections of what the owner changes.
	Settings Pattern = "settings"
)

// value: the six patterns, in the order they were accepted.
var Patterns = []Pattern{Dashboard, Listing, Object, Gallery, Prose, Settings}

// value: the blocks each pattern holds at the top of its page, by the word each block says of its kind. What a split
// or a tree holds inside is held to `Sound` alone.
var held = map[Pattern][]string{
	Dashboard: {"notice", "tiles", "briefs", "table", "cards", "split", "shares"},
	Listing:   {"notice", "table"},
	Object:    {"notice", "tiles", "briefs", "table", "facts", "holds", "cards", "code", "words", "list", "split", "form"},
	Gallery:   {"notice", "cards"},
	Prose:     {"notice", "browser", "code", "words"},
	Settings:  {"notice", "facts", "words", "list", "form"},
}

// value: the kinds of block a pattern holds; none for a word that is no pattern.
func (p Pattern) Holds() []string {
	return slices.Clone(held[p])
}

// invariant: a pattern refuses a block it does not hold, in a sentence, before the document is sent: a table page
// never grows a row of tiles, and a page says one of the six.
func (d Document) Fits(pattern Pattern) error {
	holds, known := held[pattern]
	if !known {
		return fmt.Errorf("the pattern %q is none of %v", pattern, Patterns)
	}
	tables := 0
	for i, block := range d.Blocks {
		if block == nil {
			return fmt.Errorf("block %d is of no kind", i+1)
		}
		kind := block.block()
		if !slices.Contains(holds, kind) {
			return fmt.Errorf("block %d is a %s, which the pattern %s does not hold: it holds %v", i+1, kind, pattern, holds)
		}
		if kind == "table" {
			tables++
		}
	}
	if pattern == Listing && tables > 1 {
		return fmt.Errorf("the pattern %s holds one table, and the page has %d", pattern, tables)
	}
	return nil
}
