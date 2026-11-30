package skeleton_test

var fixturesA08 = []fixture{
	{custody, "an extension that keeps a chain of steps of its own", func(f map[string]string) {
		f["extensions/accounts/migrations/0001.go"] = "package migrations\n"
	}, "extensions/accounts/migrations/0001.go: an extension keeps nothing only the owner can redo: a folder `migrations` is the engine's", "An extension keeps what only the owner can redo"},
	{custody, "an extension that keeps a vault of its own", func(f map[string]string) {
		f["extensions/accounts/internal/infrastructure/vault/keys.go"] = "package vault\n"
	}, "extensions/accounts/internal/infrastructure/vault/keys.go: an extension keeps nothing only the owner can redo: a folder `vault` is the engine's", ""},
}
