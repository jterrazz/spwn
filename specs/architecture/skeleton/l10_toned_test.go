package skeleton_test

import (
	"strings"
)

var fixturesL10 = []fixture{
	{toned, "a presenter that gives a row a tone nothing declares", func(f map[string]string) {
		f["app/cli/presentation/presenter/machines.go"] = "package presenter\n\nvar row = Row{Tone: \"loud\"}\n"
	}, ""},
	{toned, "a command line with no tone", func(f map[string]string) {
		f["app/cli/messages.yaml"] = strings.Replace(soundMessages, "tones:\n    - {name: quiet, means: 'It matters less.'}\n", "", 1)
	}, ""},
	{toned, "a tone that does not say what it means", func(f map[string]string) {
		f["app/cli/messages.yaml"] = strings.Replace(soundMessages, "means: 'It matters less.'", "means: ''", 1)
	}, ""},
	{toned, "a presenter that writes an escape of the terminal", func(f map[string]string) {
		f["app/cli/presentation/presenter/machines.go"] = "package presenter\n\nconst red = \"\\x1b[31m\"\n"
	}, "A presenter picks a colour"},
	{toned, "the connector that writes an escape of the terminal", func(f map[string]string) {
		f["app/cli/infrastructure/outbound/engine/socket.go"] = "package engine\n\nconst bold = \"\\033[1m\"\n"
	}, ""},
}
