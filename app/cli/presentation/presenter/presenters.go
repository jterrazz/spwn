package presenter

import (
	"spwn.sh/app/cli/presentation/ui"
	"spwn.sh/core/kernel/page"
)

// value: the presenter of each call of the core whose document is no page, by the name of the call. A call of the
// core that is in neither this table nor `pending.txt` is refused by the rules; a page is drawn by `blocks.go`.
var presenters = map[string]func(document any) (ui.View, bool){
	"machines.list":     fleet,
	"machines.start":    machine,
	"machinefile.plan":  plan,
	"machinefile.apply": applied,
	"journal.show":      shown,
	"engine.notices":    noticed,
}

// value: the calls a presenter of this table draws, in no order.
func Calls() []string {
	var calls []string
	for call := range presenters {
		calls = append(calls, call)
	}
	return calls
}

// invariant: a document of blocks is drawn by the one generic presenter, whoever answered it, a brick or an
// extension; any other is drawn by the presenter of its call, and one with none is not drawn here.
func Present(call string, document any) (ui.View, bool) {
	if blocks, isPage := document.(page.Document); isPage {
		return Blocks(blocks), true
	}
	present, has := presenters[call]
	if !has {
		return ui.View{}, false
	}
	return present(document)
}
