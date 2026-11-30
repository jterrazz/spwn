package overview_test

import (
	"strings"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/core/finding"
	"github.com/jterrazz/studio-station/apps/engine/core/machine"
	"github.com/jterrazz/studio-station/apps/engine/core/section"
	"github.com/jterrazz/studio-station/apps/engine/core/verdict"
	"github.com/jterrazz/studio-station/apps/engine/overview"
)

func TestTheWordsOfAReportLoseEveryControlAndBidiCharacter(t *testing.T) {
	// value: a line break, an escape that clears a terminal, and a
	// right-to-left override, around a word.
	moved := "a\nb" + string(rune(0x1b)) + "[2Jc" + string(rune(0x202e)) + "d"
	const plain = "ab[2Jcd"
	got := overview.Summary{
		Machines: moved, Verdict: verdict.Verdict{Sentence: moved, Line: moved},
		Head:      overview.Head{Verdict: &verdict.Verdict{Sentence: moved, Line: moved}},
		Needs:     []overview.Need{{Subject: moved, Text: moved, Detail: moved, Noun: moved, Path: moved, Command: moved}, {Theirs: moved}},
		Lines:     []overview.Line{{Unread: moved, Parts: []overview.Part{{Word: moved}}}},
		VMs:       []overview.VM{{Name: moved, Failing: moved}},
		Readiness: []overview.Check{{Name: moved, Value: moved, Detail: moved}},
	}.Reported("mac-mini", "mac-mini", func(string) bool { return false })
	need, check := got.Needs[0], got.Readiness[0]
	for said, word := range map[string]string{
		"a need's text": need.Text, "a need's detail": need.Detail, "a need's file": need.Path, "the line a need said": need.Theirs,
		"the line a need said as Theirs": got.Needs[1].Theirs, "a need's subject": need.Subject, "a need's noun": need.Noun,
		"the verdict's sentence": got.Verdict.Sentence, "the verdict's line": got.Verdict.Line,
		"the head's sentence": got.Head.Verdict.Sentence, "the head's line": got.Head.Verdict.Line,
		"the machines' sentence": got.Machines, "a line's reason": got.Lines[0].Unread, "a part's word": got.Lines[0].Parts[0].Word,
		"a VM's name": got.VMs[0].Name, "a VM's failing step": got.VMs[0].Failing,
		"a check's name": check.Name, "a check's value": check.Value, "a check's detail": check.Detail,
	} {
		if word != plain {
			t.Errorf("%s is reported as %q, want %q: no line break, no escape, no bidi override", said, word, plain)
		}
	}
	marked := overview.Summary{
		Engine: overview.Engine(moved), Head: overview.Head{Kind: machine.Kind(moved)}, Verdict: verdict.Verdict{Tone: verdict.Tone(moved)},
		Needs:     []overview.Need{{Section: section.ID(moved), Severity: finding.Severity(moved), Upkeep: overview.Upkeep(moved), Verb: overview.Verb(moved), Mark: overview.Mark(moved)}},
		Lines:     []overview.Line{{Section: section.ID(moved), Parts: []overview.Part{{State: catalog.State(moved), Key: moved}}}},
		Readiness: []overview.Check{{State: catalog.State(moved)}},
	}.Reported("mac-mini", "mac-mini", func(string) bool { return false })
	stated, part := marked.Needs[0], marked.Lines[0].Parts[0]
	for said, word := range map[string]string{
		"the engine's state": string(marked.Engine), "the head's kind": string(marked.Head.Kind), "the verdict's tone": string(marked.Verdict.Tone),
		"a need's section": string(stated.Section), "a need's severity": string(stated.Severity), "a need's upkeep": string(stated.Upkeep),
		"a need's verb": string(stated.Verb), "a need's mark": string(stated.Mark), "a line's section": string(marked.Lines[0].Section),
		"a part's state": string(part.State), "a part's key": part.Key, "a check's state": string(marked.Readiness[0].State),
	} {
		if word != plain {
			t.Errorf("%s is reported as %q, want %q: a state, a kind or a key is a plain word too", said, word, plain)
		}
	}
	quiet := overview.Summary{Needs: []overview.Need{{Text: "Firewall: off — 2 mises à jour"}}}
	if kept := quiet.Reported("mac-mini", "mac-mini", func(string) bool { return false }).Needs[0].Text; !strings.Contains(kept, "— 2 mises à jour") {
		t.Errorf("words that move nothing are reported as %q", kept)
	}
}
