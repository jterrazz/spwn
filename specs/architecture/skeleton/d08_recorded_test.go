package skeleton_test

var fixturesD08 = []fixture{
	{recorded, "a record an extension keeps as a history", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] += "histories: [seen]\n"
		f[machineBrick] += "    records: [accounts.seen]\n"
	}, ""},
	{recorded, "a record two bricks keep", func(f map[string]string) {
		f[machineBrick] += "    records: [machine.machines]\n"
		f["core/machine/setting/brick.yaml"] += "publishes:\n    records: [machine.machines]\n"
	}, "A record has two owners"},
	{recorded, "a primitive that keeps a record of another noun", func(f map[string]string) {
		f["primitives/board/brick.yaml"] += "    records: [machine.threads]\n"
	}, ""},
	{recorded, "a record with no store in its name", func(f map[string]string) {
		f[machineBrick] += "    records: [machines]\n"
	}, ""},
}
