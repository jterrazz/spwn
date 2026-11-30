package skeleton_test

import (
	"strings"
)

var fixturesL20 = []fixture{
	{sentences, "a message that holds a description in the place of its sentence", func(f map[string]string) {
		f["app/cli/messages.yaml"] = strings.Replace(soundMessages, "exits:", "    - {id: declined, exit: 3}\nexits:", 1)
	}, "app/cli/messages.yaml: the message declined holds neither the sentence it says nor, under `owed`, what it must say", "A message has no sentence"},
	{sentences, "a message that both says and owes", func(f map[string]string) {
		f["app/cli/messages.yaml"] = strings.Replace(soundMessages, "says: 'Spwn is not open.'", "says: 'Spwn is not open.', owed: 'That it is closed.'", 1)
	}, "app/cli/messages.yaml: the message not-open holds its sentence and says it is owed", ""},
	{sentences, "a word that does not say what it leads", func(f map[string]string) {
		f["app/cli/messages.yaml"] = strings.Replace(soundMessages, "leads: 'An aside.'", "leads: ''", 1)
	}, "app/cli/messages.yaml: the word aside does not hold the word it draws and what it leads", ""},
	{sentences, "a presenter that words an empty list", func(f map[string]string) {
		f["app/cli/presentation/presenter/machines.go"] = "package presenter\n\nconst empty = `No machine yet`\n"
	}, "app/cli/presentation/presenter/machines.go: says `No machine yet`: no code of the command line forms a sentence", ""},
	{sentences, "the entry of the program that words a refusal", func(f map[string]string) {
		f["app/cli/main.go"] += "\nconst refused = \"Not open\"\n"
	}, `app/cli/main.go: says "Not open": no code of the command line forms a sentence`, ""},
	{sentences, "the connector that words a refusal", func(f map[string]string) {
		f["app/cli/infrastructure/outbound/engine/socket.go"] = "package engine\n\nconst refused = \"spwn is not open\"\n"
	}, `app/cli/infrastructure/outbound/engine/socket.go: says "spwn is not open": no code of the command line forms a sentence`, ""},
	{sentences, "the parsing of a command that words a refusal", func(f map[string]string) {
		f["app/cli/application/command/parse.go"] = "package command\n\nconst refused = \"The machine is not there\"\n"
	}, `app/cli/application/command/parse.go: says "The machine is not there": no code of the command line forms a sentence`, "A command forms a sentence"},
}
