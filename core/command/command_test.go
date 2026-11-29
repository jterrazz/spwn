package command_test

import (
	"bytes"
	"context"
	"testing"

	"spwn.sh/core/call"
	"spwn.sh/core/command"
	"spwn.sh/core/failure"
	"spwn.sh/core/generator"
)

type greetInput struct {
	Name  string `json:"name" call:"argument" help:"who is greeted"`
	Voice string `json:"voice" call:"flag" help:"how it is said"`
}

type greeting struct {
	Text  string   `json:"text"`
	Heard []listen `json:"heard"`
}

type listen struct {
	Rank int    `json:"rank"`
	Who  string `json:"who"`
}

var nobody = failure.Mode{Code: "specimen.nobody", Type: failure.Refused, When: "the name is empty", Repair: "name someone"}

var greet = call.Bind(call.Declaration[greetInput, greeting]{
	Name:    "specimen.greet",
	Summary: "Greet someone.",
	Example: "specimen greet ada --voice loud",
	Errors:  []failure.Mode{nobody},
}, func(_ context.Context, in greetInput) (greeting, error) {
	if in.Name == "" {
		return greeting{}, nobody.Of(in.Name)
	}
	return greeting{Text: "hello " + in.Name + in.Voice, Heard: []listen{{1, in.Name}}}, nil
})

const help = `demo specimen greet <name> [--voice <voice>] [--json]

Greet someone.

Inputs
  <name>: who is greeted
  --voice: how it is said

Example
  demo specimen greet ada --voice loud

Errors
  specimen.nobody (refused, exit 2): the name is empty
    repair: name someone
`

const skill = "---\nname: specimen\ndescription: A brick to greet with.\n---\n\n# specimen\n\nA brick to greet with.\n\n" +
	"Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.\n\n" +
	"## specimen greet\n\nGreet someone.\n\n```sh\ndemo specimen greet ada --voice loud\n```\n\n" +
	"Usage: `demo specimen greet <name> [--voice <voice>] [--json]`\n\n" +
	"- `<name>`: who is greeted\n- `--voice`: how it is said\n\nWhen it fails:\n\n" +
	"- `specimen.nobody` (refused, exit 2): the name is empty. Repair: name someone.\n"

func TestOneDeclarationGivesTheCommandItsHelpAndTheSkill(t *testing.T) {
	cases := map[string]struct {
		args   []string
		exit   failure.Exit
		stdout string
		stderr string
	}{
		"the index lists every call": {nil, 0, "demo <brick> <verb> <inputs> [--json] [--help]\n\n  specimen greet: Greet someone.\n", ""},
		"help is the declaration":    {[]string{"specimen", "greet", "--help"}, 0, help, ""},
		"text":                       {[]string{"specimen", "greet", "ada", "--voice", "!"}, 0, "text: hello ada!\n1  ada\n", ""},
		"a document":                 {[]string{"specimen", "greet", "ada", "--voice=!", "--json"}, 0, `{"text":"hello ada!","heard":[{"rank":1,"who":"ada"}]}` + "\n", ""},
		"a declared failure":         {[]string{"specimen", "greet", ""}, 2, "", "error: specimen.nobody\n  the name is empty\n  repair: name someone\n"},
		"a declared failure, as a document": {
			[]string{"specimen", "greet", "", "--json"}, 2,
			`{"error":{"code":"specimen.nobody","type":"refused","subject":"","when":"the name is empty","repair":"name someone"}}` + "\n", "",
		},
		"an unknown command": {
			[]string{"specimen", "shout"}, 2, "",
			"error: command.unknown: specimen shout\n  no call of this program has that name\n  repair: run the program with no argument to list every command\n",
		},
		"a missing argument": {
			[]string{"specimen", "greet"}, 2, "",
			"error: command.bad-usage: demo specimen greet <name> [--voice <voice>] [--json]\n  the words given are not the inputs the command reads\n  repair: run the command with --help to read its inputs\n",
		},
		"an unknown flag": {
			[]string{"specimen", "greet", "ada", "--colour", "red"}, 2, "",
			"error: command.bad-usage: demo specimen greet <name> [--voice <voice>] [--json]\n  the words given are not the inputs the command reads\n  repair: run the command with --help to read its inputs\n",
		},
		"a flag with no value": {
			[]string{"specimen", "greet", "ada", "--voice"}, 2, "",
			"error: command.bad-usage: specimen greet ada --voice\n  the words given are not the inputs the command reads\n  repair: run the command with --help to read its inputs\n",
		},
	}
	for name, c := range cases {
		var stdout, stderr bytes.Buffer
		program := command.Program{Name: "demo", Calls: []call.Handler{greet}, Out: &stdout, Err: &stderr}
		exit := program.Run(context.Background(), c.args)
		if exit != c.exit || stdout.String() != c.stdout || stderr.String() != c.stderr {
			t.Errorf("%s:\n exit %d, want %d\n stdout %q\n   want %q\n stderr %q\n   want %q", name, exit, c.exit, stdout.String(), c.stdout, stderr.String(), c.stderr)
		}
	}
	if got := generator.Skill("demo", "specimen", "A brick to greet with.", []call.Meta{greet.Meta()}); got != skill {
		t.Errorf("the skill:\n%s\nwant:\n%s", got, skill)
	}
}
