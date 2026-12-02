package generator_test

import (
	"context"
	"testing"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/generator"
)

type greetInput struct {
	Name  string `json:"name" call:"argument" help:"who is greeted"`
	Voice string `json:"voice" call:"flag" help:"how it is said"`
}

var greet = call.Bind(call.Declaration[greetInput, struct{}]{
	Name:    "specimen.greet",
	Summary: "Greet someone.",
	Example: "specimen greet ada --voice loud",
	Errors:  []failure.Mode{{Code: "specimen.nobody", Type: failure.Refused, When: "the name is empty", Repair: "name someone"}},
}, func(context.Context, greetInput) (struct{}, error) { return struct{}{}, nil })

const skill = "---\nname: specimen\ndescription: A brick to greet with.\n---\n\n# specimen\n\nA brick to greet with.\n\n" +
	"Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.\n\n" +
	"## specimen greet\n\nGreet someone.\n\n```sh\ndemo specimen greet ada --voice loud\n```\n\n" +
	"Usage: `demo specimen greet <name> [--voice <voice>] [--json]`\n\n" +
	"- `<name>`: who is greeted\n- `--voice`: how it is said\n\nWhen it fails:\n\n" +
	"- `specimen.nobody` (refused, exit 2): the name is empty. Repair: name someone.\n"

func TestTheSkillIsBuiltFromTheDeclarations(t *testing.T) {
	if got := generator.Skill("demo", "specimen", "A brick to greet with.", []call.Meta{greet.Meta()}); got != skill {
		t.Errorf("the skill:\n%s\nwant:\n%s", got, skill)
	}
}
