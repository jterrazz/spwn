package skeleton_test

var fixturesL16 = []fixture{
	{flow, "the parsing of a command that imports what draws", func(f map[string]string) {
		f["app/cli/application/command/parse.go"] = "package command\n\nimport _ \"spwn.sh/app/cli/presentation/ui\"\n"
	}, "app/cli/application/command/parse.go: imports app/cli/presentation/ui: a command crosses its face one way, and what parses and asks knows neither what draws nor what reaches out", "A command is drawn where it is parsed"},
	{flow, "an adapter that imports a presenter", func(f map[string]string) {
		f["app/cli/infrastructure/outbound/terminal/draw.go"] = "package terminal\n\nimport _ \"spwn.sh/app/cli/presentation/presenter\"\n"
	}, "app/cli/infrastructure/outbound/terminal/draw.go: imports app/cli/presentation/presenter: an adapter draws the generic UI and knows no presenter, so it knows no noun", ""},
	{flow, "what reaches out that imports what comes in", func(f map[string]string) {
		f["app/cli/infrastructure/outbound/engine/socket.go"] = "package engine\n\nimport _ \"spwn.sh/app/cli/infrastructure/inbound/hidden\"\n"
	}, "app/cli/infrastructure/outbound/engine/socket.go: imports app/cli/infrastructure/inbound/hidden: what reaches out is never started by what comes in", ""},
	{flow, "a presenter that imports what reaches the engine", func(f map[string]string) {
		f["app/cli/presentation/presenter/machines.go"] = "package presenter\n\nimport _ \"spwn.sh/app/cli/infrastructure/outbound/engine\"\n"
	}, "app/cli/presentation/presenter/machines.go: imports app/cli/infrastructure/outbound/engine: a command crosses its face one way, and what draws knows neither what parses nor what reaches out", ""},
}
