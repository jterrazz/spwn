package skeleton_test

import (
	"strings"
)

var fixturesL09 = []fixture{
	{storied, "a command with no story and no pending line", func(f map[string]string) {
		f["app/cli/specs/stories/pending.txt"] = strings.Replace(soundPending, "command open\n", "", 1)
	}, "app/cli/specs/stories/pending.txt: `command open` has no story and no line here", "A command has no story"},
	{storied, "a message with no story and no pending line", func(f map[string]string) {
		f["app/cli/specs/stories/pending.txt"] = strings.Replace(soundPending, "message not-open\n", "", 1)
	}, "app/cli/specs/stories/pending.txt: `message not-open` has no story and no line here", "A message has no story"},
	{storied, "a refusal of a command with no story and no pending line", func(f map[string]string) {
		f["app/cli/specs/stories/pending.txt"] = strings.Replace(soundPending, "refusal board post not-open\n", "", 1)
	}, "app/cli/specs/stories/pending.txt: `refusal board post not-open` has no story and no line here", "A refusal has no story"},
	{storied, "an option every command takes, with no story and no pending line", func(f map[string]string) {
		f["app/cli/specs/stories/pending.txt"] = strings.Replace(soundPending, "option --json\n", "", 1)
	}, "app/cli/specs/stories/pending.txt: `option --json` has no story and no line here", ""},
	{storied, "an option of one command with no story and no pending line", func(f map[string]string) {
		f["primitives/board/brick.yaml"] += "    plans: [board.post]\n"
	}, "app/cli/specs/stories/pending.txt: `option board post --plan` has no story and no line here", "An option has no story"},
	{storied, "an exit status with no story and no pending line", func(f map[string]string) {
		f["app/cli/specs/stories/pending.txt"] = strings.Replace(soundPending, "exit 3\n", "", 1)
	}, "app/cli/specs/stories/pending.txt: `exit 3` has no story and no line here", ""},
	{storied, "a failure of the engine with no story and no pending line", func(f map[string]string) {
		f[goneFile] = gone
	}, "app/cli/specs/stories/pending.txt: `failure machines.gone` has no story and no line here", "A sentence of the engine has no story"},
	{storied, "a failure of an extension with no story and no pending line", func(f map[string]string) {
		f["extensions/accounts/contract/errors.go"] = "package contract\n\nvar Out = extension.Mode{\n\tCode:   \"accounts.signed-out\",\n\tType:   extension.Refused,\n\tWhen:   \"nobody is signed in\",\n\tRepair: \"sign in\",\n}\n"
	}, "extensions/accounts/specs/stories/pending.txt: `failure accounts.signed-out` has no story and no line here", ""},
	{storied, "a pending line whose story is told", func(f map[string]string) {
		f["app/cli/specs/stories/pending.txt"] += "command board post\n"
	}, "app/cli/specs/stories/pending.txt: `command board post` is pending, and app/cli/specs/stories/board/post.spec.yaml tells it: the pending list only shrinks", ""},
	{storied, "a pending line that names nothing owed", func(f map[string]string) {
		f["app/cli/specs/stories/pending.txt"] += "command machines fly\n"
	}, "app/cli/specs/stories/pending.txt: says `command machines fly`, which nothing owes", ""},
	{storied, "the command of a living extension with no story and no line", func(f map[string]string) {
		f["extensions/accounts/specs/stories/pending.txt"] = "refusal accounts list not-open\n"
	}, "extensions/accounts/specs/stories/pending.txt: `command accounts list` has no story and no line here", ""},
	{storied, "a story that is an empty file", func(f map[string]string) {
		f["app/cli/specs/stories/open/opens.spec.yaml"] = ""
	}, "app/cli/specs/stories/open/opens.spec.yaml: is no story: a story is a document of `@jterrazz/test`, a `description` and `runs`, each a `command` with what it must print", "A story asserts nothing"},
	{storied, "a story whose run asserts nothing", func(f map[string]string) {
		f["app/cli/specs/stories/open/opens.spec.yaml"] = "description: 'It opens.'\nruns:\n    - command: 'open'\n"
	}, "app/cli/specs/stories/open/opens.spec.yaml: is no story: a story is a document of `@jterrazz/test`", ""},
	{storied, "a story that runs nothing declared", func(f map[string]string) {
		f["app/cli/specs/stories/open/opens.spec.yaml"] = "description: 'It flies.'\nruns:\n    - command: 'machines fly'\n      exit: 5\n      stdout: |\n          flown\n"
	}, "app/cli/specs/stories/open/opens.spec.yaml: tells nothing that is owed: no command, option, refusal, message, exit or failure declared is in its runs", ""},
	{storied, "a refusal whose message nothing declares", func(f map[string]string) {
		f["app/cli/messages.yaml"] = strings.Replace(soundMessages, "not-open", "closed", 1)
	}, "app/cli/messages.yaml: declares no message not-open, which `machines list` refuses with", ""},
	{storied, "a sentence with two owners", func(f map[string]string) {
		f["app/cli/messages.yaml"] = strings.Replace(soundMessages, "exits:", "    - {id: not-open, exit: 3, says: 'It is closed.'}\nexits:", 1)
	}, "app/cli/messages.yaml: declares the message not-open twice: a sentence has one owner", ""},
	{storied, "a message that exits with a status nothing declares", func(f map[string]string) {
		f["app/cli/messages.yaml"] = strings.Replace(soundMessages, "exit: 3", "exit: 4", 1)
	}, "app/cli/messages.yaml: the message not-open exits with 4, which is no status the command line declares", ""},
	{storied, "a word with no story and no pending line", func(f map[string]string) {
		f["app/cli/specs/stories/pending.txt"] = strings.Replace(soundPending, "word aside\n", "", 1)
	}, "app/cli/specs/stories/pending.txt: `word aside` has no story and no line here", ""},
	{storied, "a word that is a message too", func(f map[string]string) {
		f["app/cli/messages.yaml"] = strings.Replace(soundMessages, "id: aside", "id: not-open", 1)
	}, "app/cli/messages.yaml: declares the word not-open twice, or as a message too: a word has one owner", ""},
	{storied, "a command told by a status alone", func(f map[string]string) {
		f["app/cli/specs/stories/open/opens.spec.yaml"] = "description: 'It opens.'\nruns:\n    - command: 'open'\n      exit: 0\n"
	}, "app/cli/specs/stories/open/opens.spec.yaml: is no story", "A command is told by a status alone"},
	{storied, "a failure told by its sentence and not by its repair", func(f map[string]string) {
		f[goneFile] = gone
		f["app/cli/specs/stories/machines/gone.spec.yaml"] = "description: 'A machine that is gone is said.'\nruns:\n    - command: 'machines list'\n      exit: 2\n      stderr: |\n          the machine is gone\n"
	}, "app/cli/specs/stories/pending.txt: `failure machines.gone` has no story and no line here", "A failure is told without its repair"},
	{storied, "a failure told by its code and not by its sentence", func(f map[string]string) {
		f[goneFile] = gone
		f["app/cli/specs/stories/machines/gone.spec.yaml"] = "description: 'A machine that is gone is said.'\nruns:\n    - command: 'machines list'\n      exit: 2\n      stderr: |\n          machines.gone\n"
	}, "app/cli/specs/stories/pending.txt: `failure machines.gone` has no story and no line here", "A failure is told by its code"},
	{storied, "a run read by a person that prints a code", func(f map[string]string) {
		f[goneFile] = gone
		f["app/cli/specs/stories/machines/gone.spec.yaml"] = "description: 'A machine that is gone is said.'\nruns:\n    - command: 'machines list'\n      exit: 2\n      stderr: |\n          machines.gone: the machine is gone\n"
	}, "app/cli/specs/stories/machines/gone.spec.yaml: `machines list` prints the code machines.gone and takes no `--json`", "A person is shown a code"},
	{storied, "a finding with no story and no pending line", func(f map[string]string) {
		f["extensions/accounts/internal/application/signins.go"] += "\nvar expired = extension.Finding{Says: \"the sign-in to \" + name + \" has expired\", Repair: \"sign in\"}\n"
	}, "extensions/accounts/specs/stories/pending.txt: `finding the sign-in to … has expired` has no story and no line here", "A finding has no story"},
	{storied, "an option a call takes, with no story and no pending line", taking("{name: all, as: switch}"),
		"app/cli/specs/stories/pending.txt: `option machines list --all` has no story and no line here", ""},
}
