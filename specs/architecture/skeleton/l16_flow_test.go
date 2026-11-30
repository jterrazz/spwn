package skeleton_test

var fixturesL16 = []fixture{
	{flow, "the parsing of a command that imports what draws", func(f map[string]string) {
		f["app/cli/application/command/parse.go"] = "package command\n\nimport _ \"spwn.sh/app/cli/presentation/ui\"\n"
	}, "A command is drawn where it is parsed"},
	{flow, "an adapter that imports a presenter", func(f map[string]string) {
		f["app/cli/infrastructure/outbound/terminal/draw.go"] = "package terminal\n\nimport _ \"spwn.sh/app/cli/presentation/presenter\"\n"
	}, ""},
	{flow, "what reaches out that imports what comes in", func(f map[string]string) {
		f["app/cli/infrastructure/outbound/engine/socket.go"] = "package engine\n\nimport _ \"spwn.sh/app/cli/infrastructure/inbound/hidden\"\n"
	}, ""},
	{flow, "a presenter that imports what reaches the engine", func(f map[string]string) {
		f["app/cli/presentation/presenter/machines.go"] = "package presenter\n\nimport _ \"spwn.sh/app/cli/infrastructure/outbound/engine\"\n"
	}, ""},
}
