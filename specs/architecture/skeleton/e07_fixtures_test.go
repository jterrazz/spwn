package skeleton_test

var fixturesE07 = []fixture{
	{"no fixture carries a secret", "a recorded session that holds a token", func(f map[string]string) {
		f["primitives/board/specs/gatewaytest/golden/session.json"] = "{\"token\": \"ghp_abcdefghijklmnopqrstuvwxyz0123456789\"}\n"
	}, ""},
	{"no fixture carries a secret", "a golden that holds a private key", func(f map[string]string) {
		f["primitives/board/specs/gatewaytest/golden/key.txt"] = "-----BEGIN OPENSSH PRIVATE KEY-----\nAAAA\n"
	}, ""},
}
