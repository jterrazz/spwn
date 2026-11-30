package skeleton_test

var fixturesA08 = []fixture{
	{custody, "an extension that keeps a chain of steps of its own", func(f map[string]string) {
		f["extensions/accounts/migrations/0001.go"] = "package migrations\n"
	}, "An extension keeps what only the owner can redo"},
	{custody, "an extension that keeps a vault of its own", func(f map[string]string) {
		f["extensions/accounts/internal/infrastructure/vault/keys.go"] = "package vault\n"
	}, ""},
}
