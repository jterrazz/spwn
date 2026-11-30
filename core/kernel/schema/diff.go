package schema

import (
	"fmt"
	"slices"
	"strings"
)

// value: one difference between two descriptions of a document, at the path of keys it is found, with what it does to
// a document written for either side: whether a document written for the description before is still read by the one
// after, and whether a document written for the one after is still read by the one before.
type Change struct {
	Path  string
	What  Difference
	Was   string
	Is    string
	Older bool
	Newer bool
}

// value: what differs, as a closed list of words.
type Difference string

const (
	FormChanged    Difference = "form"
	KeyAdded       Difference = "key-added"
	KeyRemoved     Difference = "key-removed"
	MadeRequired   Difference = "made-required"
	MadeOptional   Difference = "made-optional"
	DefaultChanged Difference = "default"
	WordAdded      Difference = "word-added"
	WordRemoved    Difference = "word-removed"
	LimitAdded     Difference = "limit-added"
	LimitRemoved   Difference = "limit-removed"
	LimitChanged   Difference = "limit-changed"
	ArmAdded       Difference = "arm-added"
	ArmRemoved     Difference = "arm-removed"
	RuleAdded      Difference = "rule-added"
	RuleRemoved    Difference = "rule-removed"
	VariantAdded   Difference = "variant-added"
	VariantRemoved Difference = "variant-removed"
)

// value: a change breaks when a document written for one side is no longer read by the other.
func (c Change) Breaks() bool { return !c.Older || !c.Newer }

// value: the change as a person reads it, at its key.
func (c Change) Says() string {
	at := subject(c.Path)
	switch c.What {
	case FormChanged:
		return fmt.Sprintf("%s was %s, and is %s", at, c.Was, c.Is)
	case KeyAdded:
		return fmt.Sprintf("%s is added, %s", at, c.Is)
	case KeyRemoved:
		return fmt.Sprintf("%s is removed; it was %s", at, c.Was)
	case MadeRequired:
		return at + " was optional, and is required"
	case MadeOptional:
		return at + " was required, and is optional"
	case DefaultChanged:
		return fmt.Sprintf("%s defaulted to `%s`, and defaults to `%s`", at, c.Was, c.Is)
	case WordAdded:
		return fmt.Sprintf("%s takes the word `%s`", at, c.Is)
	case WordRemoved:
		return fmt.Sprintf("%s no longer takes the word `%s`", at, c.Was)
	case LimitAdded:
		return fmt.Sprintf("%s is held to %s", at, c.Is)
	case LimitRemoved:
		return fmt.Sprintf("%s is no longer held to %s", at, c.Was)
	case LimitChanged:
		return fmt.Sprintf("%s was held to %s, and is held to %s", at, c.Was, c.Is)
	case ArmAdded:
		return fmt.Sprintf("%s may be written with `%s`", at, c.Is)
	case ArmRemoved:
		return fmt.Sprintf("%s may no longer be written with `%s`", at, c.Was)
	case RuleAdded:
		return fmt.Sprintf("%s is held to the rule `%s`", at, c.Is)
	case RuleRemoved:
		return fmt.Sprintf("%s is no longer held to the rule `%s`", at, c.Was)
	case VariantAdded:
		return fmt.Sprintf("%s may be the variant `%s`", at, c.Is)
	case VariantRemoved:
		return fmt.Sprintf("%s may no longer be the variant `%s`", at, c.Was)
	}
	panic("schema: a change with no words: " + string(c.What))
}

// invariant: two descriptions are compared by what a document can write, never by the words that describe it: a
// sentence, the noun of an object, the order of the keys and a role change nothing; every other difference is one
// change, found in the order of the keys, each classified in the two directions a document can travel.
func Diff(before, after Shape) []Change {
	var changes []Change
	differ(&changes, "", before, after)
	return changes
}

func differ(changes *[]Change, path string, before, after Shape) {
	add := func(what Difference, was, is string, older, newer bool) {
		*changes = append(*changes, Change{Path: path, What: what, Was: was, Is: is, Older: older, Newer: newer})
	}
	if before.Form != after.Form {
		add(FormChanged, before.typed(), after.typed(), false, false)
		return
	}
	limits(add, before.Limits, after.Limits)
	was, is := values(before.Words), values(after.Words)
	for _, word := range is {
		if !slices.Contains(was, word) {
			add(WordAdded, "", word, true, false)
		}
	}
	for _, word := range was {
		if !slices.Contains(is, word) {
			add(WordRemoved, word, "", false, true)
		}
	}
	if before.Of != nil && after.Of != nil {
		differ(changes, path, *before.Of, *after.Of)
	}
	if before.Form == "one-of" {
		for _, word := range keysOf(before.Fields, after.Fields) {
			old, held := fieldOf(before.Fields, word)
			now, holds := fieldOf(after.Fields, word)
			switch {
			case !held:
				add(VariantAdded, "", word, true, false)
			case !holds:
				add(VariantRemoved, word, "", false, true)
			default:
				differ(changes, joined(path, word), old.Shape, now.Shape)
			}
		}
		return
	}
	if before.Form != "object" {
		return
	}
	for _, key := range keysOf(before.Fields, after.Fields) {
		old, held := fieldOf(before.Fields, key)
		now, holds := fieldOf(after.Fields, key)
		at := joined(path, key)
		switch {
		case !held:
			*changes = append(*changes, Change{Path: at, What: KeyAdded, Is: presented(now), Older: now.Presence != Always, Newer: false})
		case !holds:
			*changes = append(*changes, Change{Path: at, What: KeyRemoved, Was: presented(old), Older: false, Newer: old.Presence != Always})
		default:
			field(changes, at, old, now)
		}
	}
	arms(add, before.Groups, after.Groups)
	for _, rule := range after.Rules {
		if !slices.ContainsFunc(before.Rules, func(r Across) bool { return r.ID == rule.ID }) {
			add(RuleAdded, "", rule.ID, false, true)
		}
	}
	for _, rule := range before.Rules {
		if !slices.ContainsFunc(after.Rules, func(r Across) bool { return r.ID == rule.ID }) {
			add(RuleRemoved, rule.ID, "", true, false)
		}
	}
}

func field(changes *[]Change, at string, old, now Field) {
	add := func(what Difference, was, is string, older, newer bool) {
		*changes = append(*changes, Change{Path: at, What: what, Was: was, Is: is, Older: older, Newer: newer})
	}
	switch {
	case old.Presence != Always && now.Presence == Always:
		add(MadeRequired, string(old.Presence), string(now.Presence), false, true)
	case old.Presence == Always && now.Presence != Always:
		add(MadeOptional, string(old.Presence), string(now.Presence), true, false)
	case old.Presence == Fallback && now.Presence == Fallback && old.Default != now.Default:
		add(DefaultChanged, old.Default, now.Default, false, false)
	}
	differ(changes, at, old.Shape, now.Shape)
}

func limits(add func(Difference, string, string, bool, bool), before, after []Limit) {
	said := func(l Limit) string {
		if l.Pattern != "" {
			return "`" + l.Pattern + "`"
		}
		if l.Min > 0 {
			return fmt.Sprintf("%s %d", l.Rule, l.Min)
		}
		return l.Rule
	}
	for _, now := range after {
		at := slices.IndexFunc(before, func(l Limit) bool { return l.Rule == now.Rule })
		switch {
		case at < 0:
			add(LimitAdded, "", said(now), false, true)
		case before[at].Pattern != now.Pattern || before[at].Min != now.Min:
			add(LimitChanged, said(before[at]), said(now), false, false)
		}
	}
	for _, old := range before {
		if !slices.ContainsFunc(after, func(l Limit) bool { return l.Rule == old.Rule }) {
			add(LimitRemoved, said(old), "", true, false)
		}
	}
}

func arms(add func(Difference, string, string, bool, bool), before, after []Choice) {
	armsOf := func(groups []Choice) []string {
		var all []string
		for _, group := range groups {
			for _, arm := range group.Arms {
				all = append(all, group.ID+"."+arm)
			}
		}
		return all
	}
	was, is := armsOf(before), armsOf(after)
	for _, arm := range is {
		if !slices.Contains(was, arm) {
			add(ArmAdded, "", arm[strings.Index(arm, ".")+1:], true, false)
		}
	}
	for _, arm := range was {
		if !slices.Contains(is, arm) {
			add(ArmRemoved, arm[strings.Index(arm, ".")+1:], "", false, true)
		}
	}
}

func presented(f Field) string {
	return f.Shape.typed() + ", " + string(f.Presence)
}

func values(words []Meaning) []string {
	listed := make([]string, len(words))
	for i, word := range words {
		listed[i] = word.Value
	}
	return listed
}

func keysOf(before, after []Field) []string {
	var keys []string
	for _, f := range append(slices.Clone(before), after...) {
		if !slices.Contains(keys, f.Key) {
			keys = append(keys, f.Key)
		}
	}
	slices.Sort(keys)
	return keys
}

func fieldOf(fields []Field, key string) (Field, bool) {
	at := slices.IndexFunc(fields, func(f Field) bool { return f.Key == key })
	if at < 0 {
		return Field{}, false
	}
	return fields[at], true
}

// value: the change report of two descriptions: how many changes, how many break, then each change with what it does
// to a document of either side; two descriptions that do not differ say so in one line.
func Report(changes []Change) string {
	if len(changes) == 0 {
		return "no change\n"
	}
	breaking := 0
	for _, c := range changes {
		if c.Breaks() {
			breaking++
		}
	}
	var b strings.Builder
	fmt.Fprintf(&b, "%d changes, %d breaking\n", len(changes), breaking)
	for _, c := range changes {
		older, newer := "read", "read"
		if !c.Older {
			older = "refused"
		}
		if !c.Newer {
			newer = "refused"
		}
		fmt.Fprintf(&b, "- %s: a document written before is %s after; one written after is %s before\n", c.Says(), older, newer)
	}
	return b.String()
}
