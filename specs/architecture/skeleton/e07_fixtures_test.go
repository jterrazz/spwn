package skeleton_test

var fixturesE07 = []fixture{
	{"no fixture carries a secret", "a recorded session that holds a token", func(f map[string]string) {
		f["primitives/board/specs/gatewaytest/golden/session.json"] = "{\"token\": \"ghp" + "_abcdefghijklmnopqrstuvwxyz0123456789\"}\n"
	}, ""},
	{"no fixture carries a secret", "a golden that holds a private key", func(f map[string]string) {
		f["primitives/board/specs/gatewaytest/golden/key.txt"] = "-----BEGIN OPENSSH " + "PRIVATE KEY-----\nAAAA\n"
	}, ""},
	{"no fixture carries a secret", "a line of Go that holds a token", func(f map[string]string) {
		f["primitives/board/internal/infrastructure/files/token.go"] = "package files\n\nconst token = \"ghp" + "_abcdefghijklmnopqrstuvwxyz0123456789\"\n"
	}, ""},
}
