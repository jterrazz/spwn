package skeleton_test

var fixturesD08 = []fixture{
	{recorded, "a record an extension keeps as a history", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] += "histories: [seen]\n"
		f[machineBrick] += "    records: [accounts.seen]\n"
	}, "core/machine/machine/brick.yaml: keeps the record accounts.seen, which extensions/accounts, as a history, keeps already", ""},
	{recorded, "a record two bricks keep", func(f map[string]string) {
		f[machineBrick] += "    records: [machine.machines]\n"
		f["core/machine/setting/brick.yaml"] += "publishes:\n    records: [machine.machines]\n"
	}, "core/machine/setting/brick.yaml: keeps the record machine.machines, which core/machine/machine keeps already", "A record has two owners"},
	{recorded, "a primitive that keeps a record", func(f map[string]string) {
		f["primitives/board/brick.yaml"] += "    records: [board.threads]\n"
	}, "primitives/board/brick.yaml: keeps the record board.threads: a record is kept by a brick of the engine or of a space", ""},
	{recorded, "a record with no store in its name", func(f map[string]string) {
		f[machineBrick] += "    records: [machines]\n"
	}, "core/machine/machine/brick.yaml: keeps the record \"machines\", which is not named `<noun>.<store>`", ""},
}
