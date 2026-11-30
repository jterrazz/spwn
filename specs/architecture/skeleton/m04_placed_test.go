package skeleton_test

var fixturesM04 = []fixture{
	{placed, "an old unit with no row", func(f map[string]string) {
		f["__legacy__/packages/world/x.go"] = "package world\n"
	}, "__legacy__/MIGRATION.md: __legacy__/packages has no row", "An old unit has no home"},
	{placed, "an old folder with a row for one half of it", func(f map[string]string) {
		f["__legacy__/apps/gate/main.go"] = "package main\n"
	}, "__legacy__/MIGRATION.md: __legacy__/apps/gate has no row", ""},
}
