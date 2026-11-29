package overview_test

import (
	"strings"
	"testing"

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
	quiet := overview.Summary{Needs: []overview.Need{{Text: "Firewall: off — 2 mises à jour"}}}
	if kept := quiet.Reported("mac-mini", "mac-mini", func(string) bool { return false }).Needs[0].Text; !strings.Contains(kept, "— 2 mises à jour") {
		t.Errorf("words that move nothing are reported as %q", kept)
	}
}
