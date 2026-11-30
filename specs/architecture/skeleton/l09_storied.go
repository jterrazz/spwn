package skeleton

import (
	"fmt"
	"maps"
	"path"
	"slices"
)

var ruleL09 = Rule{ID: "L-09", Name: "every command, option, refusal and sentence has a story", Protects: "what a person types and what a person reads is told by a document of the test framework that crosses the built program and asserts something, or waits on a list that only shrinks: each command, told by a run that asserts what it prints, each option and refusal its marks and its inputs give it, each message and exit status, and each failure and finding, told by the sentence a person reads and never by a code, which no run prints without `--json`", Check: Tree.storied}

// invariant: every command, option, refusal and sentence has a story, or a line of a pending list that only
// shrinks. What has neither is refused, and so is a line whose story is told, a line nothing owes, a story that
// asserts nothing and a story that tells nothing owed.
func (t Tree) storied() []string {
	var v []string
	stand, said := t.standings()
	owed := t.owes()
	for _, list := range slices.Sorted(maps.Keys(owed)) {
		done := map[string]bool{}
		for _, owes := range owed[list] {
			at := stand[list][owes.line]
			switch {
			case done[owes.line]:
			case at.teller == "" && !at.pending:
				v = append(v, fmt.Sprintf("%s: `%s` has no story and no line here: a story of `%s` tells it under %s, or it waits on this list", list, owes.line, framework, path.Dir(list)))
			case at.teller != "" && at.pending:
				v = append(v, fmt.Sprintf("%s: `%s` is pending, and %s tells it: the pending list only shrinks", list, owes.line, at.teller))
			}
			done[owes.line] = true
		}
		v = append(v, said[list]...)
	}
	file := path.Join(t.face(), messagesFile)
	sayings := t.sayings()
	ids := map[string]bool{}
	for _, message := range sayings.Messages {
		if ids[message.ID] {
			v = append(v, fmt.Sprintf("%s: declares the message %s twice: a sentence has one owner", file, message.ID))
		}
		ids[message.ID] = true
		if !slices.ContainsFunc(sayings.Exits, func(exit Exit) bool { return exit.Code == message.Exit }) {
			v = append(v, fmt.Sprintf("%s: the message %s exits with %d, which is no status the command line declares", file, message.ID, message.Exit))
		}
	}
	for _, word := range sayings.Words {
		if ids[word.ID] {
			v = append(v, fmt.Sprintf("%s: declares the word %s twice, or as a message too: a word has one owner", file, word.ID))
		}
		ids[word.ID] = true
	}
	missing := map[string]bool{}
	for _, o := range t.offers() {
		for _, id := range o.refusals() {
			if !ids[id] && !missing[id] {
				missing[id] = true
				v = append(v, fmt.Sprintf("%s: declares no message %s, which `%s` refuses with", file, id, o.words))
			}
		}
	}
	return v
}
