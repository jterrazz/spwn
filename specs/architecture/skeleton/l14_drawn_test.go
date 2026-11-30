package skeleton_test

var fixturesL14 = []fixture{
	{drawn, "a call of the core drawn by no presenter", func(f map[string]string) {
		f["app/cli/presentation/presenter/presenters.go"] = soundPresenters
		f["app/cli/presentation/presenter/pending.txt"] = ""
	}, "app/cli/presentation/presenter: board.post is drawn by no presenter and waits on no line of pending.txt", "A call of the core is drawn by nothing"},
	{drawn, "a call drawn and pending at once", func(f map[string]string) {
		f["app/cli/presentation/presenter/presenters.go"] = soundPresenters
		f["app/cli/presentation/presenter/pending.txt"] = soundDrawnPending + "machines.list\n"
	}, "app/cli/presentation/presenter: machines.list is pending, and presenters.go draws it: the pending list only shrinks", ""},
	{drawn, "a pending call the core does not declare", func(f map[string]string) {
		f["app/cli/presentation/presenter/presenters.go"] = soundPresenters
		f["app/cli/presentation/presenter/pending.txt"] = soundDrawnPending + "nope.nothing\n"
	}, "app/cli/presentation/presenter: nope.nothing is no call of the core", ""},
}
