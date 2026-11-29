package machinefile

import (
	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/machinefile"
	"github.com/jterrazz/studio-station/apps/engine/page"
)

// value: the method column of a file's row: what is written is a file,
// whatever method carries its package.
const fileMethod = "file"

// value: the words of a file a setting writes that the line's app brings.

const BroughtBy = "brought by "

func undeclared(l machinefile.Line) string {
	if l.Undeclared {
		return catalog.WritesUndeclared
	}
	return ""
}

// value: the machine's `spwn` skill, each copy a run writes at its end,
// said with the rest of what it writes.
func skillSection(p machinefile.Plan) []page.Section {
	if len(p.Skill) == 0 {
		return nil
	}
	rows := make([]page.Row, 0, len(p.Skill))
	for _, w := range p.Skill {
		rows = append(rows, page.Row{ID: "skill/" + w.Path, Label: "spwn skill", Mark: page.Absent, Cells: []page.Value{page.Texts(fileMethod)}, Detail: page.Texts(append(w.Words(), machinefile.OnlyWhereItDiffers)...)})
	}
	return []page.Section{section("skill", "Written at its end", rows)}
}

func fileRows(l machinefile.Line) []page.Row {
	rows := make([]page.Row, 0, len(l.Writes))
	for _, w := range l.Writes {
		label, words := l.Step.Package, w.Words()
		if w.Setting != "" {
			label, words = w.Setting, append(words, BroughtBy+l.Step.Package)
		}
		rows = append(rows, page.Row{ID: l.Step.Package + "/" + w.Path, Label: label, Mark: page.Absent, Cells: []page.Value{page.Texts(fileMethod)}, Detail: page.Texts(words...)})
	}
	return rows
}
