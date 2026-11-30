package specs_test

import (
	"testing"

	"spwn.sh/app/cli/infrastructure/outbound/terminal"
	"spwn.sh/app/cli/presentation/ui"
)

// invariant: a table is aligned in the cells a terminal draws, never in runes: a wide name takes two cells a letter,
// a combining mark none, so every column after it starts at the same place.
func TestATableIsAlignedInDisplayCells(t *testing.T) {
	view := ui.View{Blocks: []ui.Block{ui.Table{Columns: []string{"NAME", "STATE"}, Rows: [][]ui.Cell{
		{ui.Plain("dev"), ui.Plain("running")},
		{ui.Plain("開発"), ui.Plain("stopped")},
		{ui.Plain("café"), ui.Plain("stopped")},
	}}}}
	got := terminal.Human(view)
	want := "\x1b[2mNAME\x1b[0m  \x1b[2mSTATE\x1b[0m\n" +
		"dev   running\n" +
		"開発  stopped\n" +
		"café  stopped\n"
	if got != want {
		t.Errorf("the table is\n%q\nwant\n%q", got, want)
	}
	fields := terminal.Human(ui.View{Blocks: []ui.Block{ui.Fields{Fields: []ui.Field{{Label: "名前", Value: ui.Plain("a")}, {Label: "state", Value: ui.Plain("b")}}}}})
	if fields != "\x1b[2m名前 \x1b[0m  a\n\x1b[2mstate\x1b[0m  b\n" {
		t.Errorf("the fields are %q", fields)
	}
}

// invariant: what a view says reaches the terminal as text alone, in both forms: an escape, a bell, a carriage return
// and every bidi control are dropped from a cell, a heading, a label and a refusal; a tab or a newline in a cell, a
// heading or a label is a blank, so a plain record stays one line; a line block and a refusal keep theirs.
func TestAReportLosesEveryControlAndBidiCharacter(t *testing.T) {
	hostile := "ok\x1b[31m red\a‮gnp.exe⁦x⁩\r\n\tend"
	view := ui.View{Blocks: []ui.Block{
		ui.Heading{Text: ui.Plain(hostile)},
		ui.Fields{Fields: []ui.Field{{Label: "na\x1bme", Value: ui.Plain(hostile)}}},
		ui.Table{Columns: []string{"A", "B"}, Rows: [][]ui.Cell{{ui.Plain(hostile), ui.Plain("b")}}},
		ui.Lines{Lines: []ui.Cell{ui.Plain("one\n\ttwo\x1b[2J‏")}},
		ui.Refusal{Says: "refused\x1b]0;title\a", Leads: "repair", Repair: "run‭ it"},
	}}
	clean := "ok[31m redgnp.exex   end"
	plain := terminal.Plain(view)
	want := clean + "\n" +
		"name\t" + clean + "\n" +
		clean + "\tb\n" +
		"one\n\ttwo[2J\n" +
		"refused]0;title\n  repair: run it\n"
	if plain != want {
		t.Errorf("the plain form is\n%q\nwant\n%q", plain, want)
	}
	human := terminal.Human(view)
	for _, r := range human {
		if r == '\a' || r == '\r' || r == '‮' || r == '⁦' || r == '⁩' || r == '‏' || r == '‭' {
			t.Errorf("the human form keeps %U: %q", r, human)
		}
	}
}
