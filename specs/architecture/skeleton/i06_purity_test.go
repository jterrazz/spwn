package skeleton_test

var fixturesI06 = []fixture{
	{purity, "a domain that reads a file", func(f map[string]string) {
		f["primitives/board/internal/domain/board.go"] = "package domain\n\nimport _ \"os\"\n"
	}, "primitives/board/internal/domain/board.go: imports os: a contract and a domain do no I/O", ""},
	{purity, "the domain of an extension that reads the clock", func(f map[string]string) {
		f["extensions/accounts/internal/domain/signin.go"] = "package domain\n\nimport _ \"time\"\n"
	}, "extensions/accounts/internal/domain/signin.go: imports time: a contract and a domain do no I/O", ""},
	{purity, "a contract that opens a socket", func(f map[string]string) {
		f["primitives/board/contract/post.go"] = "package contract\n\nimport _ \"net\"\n"
	}, "primitives/board/contract/post.go: imports net: a contract and a domain do no I/O", ""},
}
