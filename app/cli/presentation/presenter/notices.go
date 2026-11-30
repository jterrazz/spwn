package presenter

import (
	"spwn.sh/app/cli/presentation/ui"
	engine "spwn.sh/core/engine/engine/contract"
)

// value: the mark each kind of notice is drawn with: an act that ended is news, a need asks for the owner.
var kinds = map[engine.Kind]ui.Mark{engine.ActEnded: ui.Fine, engine.NewNeed: ui.Degraded}

// value: one notice of `engine.notices`, as a terminal that watches it draws it: its kind, its title and its line, as
// the engine wrote them.
func noticed(document any) (ui.View, bool) {
	notice, is := document.(engine.Notice)
	if !is {
		return ui.View{}, false
	}
	return ui.View{Blocks: []ui.Block{ui.Table{Columns: []string{"kind", "title", "body"}, Rows: [][]ui.Cell{{
		{Text: string(notice.Kind), Mark: kinds[notice.Kind]},
		{Text: notice.Title, Tone: ui.Strong},
		ui.Plain(notice.Body),
	}}}}}, true
}
