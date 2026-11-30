package command_test

import (
	"context"
	"strings"
	"testing"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/failure"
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

func TestOneDeclarationGivesTheCommandAndItsHelp(t *testing.T) {
	cases := map[string]struct {
		args     []string
		exit     failure.Exit
		answered string
		refused  string
	}{
		"the index lists every call": {nil, 0, "demo <brick> <verb> <inputs> [--json] [--help]\n\n  specimen greet: Greet someone.\n", ""},
		"help is the declaration":    {[]string{"specimen", "greet", "--help"}, 0, help, ""},
		"a document":                 {[]string{"specimen", "greet", "ada", "--voice=!"}, 0, `{"text":"hello ada!","heard":[{"rank":1,"who":"ada"}]}` + "\n", ""},
		"a declared failure":         {[]string{"specimen", "greet", ""}, 2, "", "specimen.nobody"},
		"an unknown command":         {[]string{"specimen", "shout"}, 2, "", "command.unknown: specimen shout"},
		"a missing argument":         {[]string{"specimen", "greet"}, 2, "", "command.bad-usage: demo specimen greet <name> [--voice <voice>] [--json]"},
		"an unknown flag":            {[]string{"specimen", "greet", "ada", "--colour", "red"}, 2, "", "command.bad-usage: demo specimen greet <name> [--voice <voice>] [--json]"},
		"a flag with no value":       {[]string{"specimen", "greet", "ada", "--voice"}, 2, "", "command.bad-usage: specimen greet ada --voice"},
	}
	for name, c := range cases {
		exit, answered, refused := command.Program{Name: "demo", Calls: []call.Handler{greet}}.Told(context.Background(), c.args)
		if exit != c.exit || answered != c.answered || refused != c.refused {
			t.Errorf("%s:\n exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q", name, exit, c.exit, answered, c.answered, refused, c.refused)
		}
	}
}

type gatherInput struct {
	Name   string   `json:"name" call:"argument" help:"what is gathered"`
	Agents []string `json:"agents" call:"flag" short:"a" help:"one who joins"`
	Voice  string   `json:"voice" call:"flag" help:"how it is said"`
}

var gather = call.Bind(call.Declaration[gatherInput, gatherInput]{
	Name:    "specimen.gather",
	Summary: "Gather some in one place.",
	Example: "specimen gather lab --agents neo --agents ada",
}, func(_ context.Context, in gatherInput) (gatherInput, error) {
	return in, nil
})

// invariant: a flag held by a list is given once per value, by its name or its letter, never both, and holds each value
// in the order typed; any other flag given again holds the last; its usage says it repeats.
func TestAFlagOfManyValuesIsGivenOncePerValue(t *testing.T) {
	usage := "command.bad-usage: demo specimen gather <name> [--agents|-a <agents>]... [--voice <voice>] [--json]"
	cases := map[string]struct {
		args     []string
		exit     failure.Exit
		answered string
		refused  string
	}{
		"each value in its order":  {[]string{"specimen", "gather", "lab", "--agents", "neo", "--agents=ada"}, 0, `{"name":"lab","agents":["neo","ada"],"voice":""}` + "\n", ""},
		"by its letter":            {[]string{"specimen", "gather", "lab", "-a", "neo", "-a", "ada"}, 0, `{"name":"lab","agents":["neo","ada"],"voice":""}` + "\n", ""},
		"a comma is a letter":      {[]string{"specimen", "gather", "lab", "--agents", "neo,ada"}, 0, `{"name":"lab","agents":["neo,ada"],"voice":""}` + "\n", ""},
		"none":                     {[]string{"specimen", "gather", "lab"}, 0, `{"name":"lab","agents":null,"voice":""}` + "\n", ""},
		"another flag given again": {[]string{"specimen", "gather", "lab", "--voice", "low", "--voice", "loud"}, 0, `{"name":"lab","agents":null,"voice":"loud"}` + "\n", ""},
		"its name and its letter":  {[]string{"specimen", "gather", "lab", "--agents", "neo", "-a", "ada"}, 2, "", usage},
	}
	for name, c := range cases {
		exit, answered, refused := command.Program{Name: "demo", Calls: []call.Handler{gather}}.Told(context.Background(), c.args)
		if exit != c.exit || answered != c.answered || refused != c.refused {
			t.Errorf("%s:\n exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q", name, exit, c.exit, answered, c.answered, refused, c.refused)
		}
	}
}

type turnInput struct {
	Part    string `json:"part" call:"argument" help:"what is turned"`
	Machine string `json:"machine" call:"flag" short:"m" help:"where it is turned"`
}

var turn = call.Bind(call.Declaration[turnInput, turnInput]{
	Name:    "specimen.turn",
	Summary: "Turn a part on one machine.",
	Example: "specimen turn lamp -m dev",
}, func(_ context.Context, in turnInput) (turnInput, error) {
	return in, nil
})

// invariant: a flag declared with a letter is written by either, never both, and its help and usage say the letter.
func TestAFlagIsWrittenByItsLetterToo(t *testing.T) {
	usage := "command.bad-usage: demo specimen turn <part> [--machine|-m <machine>] [--json]"
	cases := map[string]struct {
		args     []string
		exit     failure.Exit
		answered string
		refused  string
	}{
		"by its letter":            {[]string{"specimen", "turn", "lamp", "-m", "dev"}, 0, `{"part":"lamp","machine":"dev"}` + "\n", ""},
		"by its name":              {[]string{"specimen", "turn", "lamp", "--machine", "dev"}, 0, `{"part":"lamp","machine":"dev"}` + "\n", ""},
		"the letter before a word": {[]string{"specimen", "turn", "-m", "dev", "lamp"}, 0, `{"part":"lamp","machine":"dev"}` + "\n", ""},
		"both":                     {[]string{"specimen", "turn", "lamp", "-m", "dev", "--machine", "lab"}, 2, "", usage},
		"a letter it does not say": {[]string{"specimen", "turn", "lamp", "-x", "dev"}, 2, "", usage},
		"its letter with no value": {[]string{"specimen", "turn", "lamp", "-m"}, 2, "", "command.bad-usage: specimen turn lamp -m"},
	}
	for name, c := range cases {
		exit, answered, refused := command.Program{Name: "demo", Calls: []call.Handler{turn}}.Told(context.Background(), c.args)
		if exit != c.exit || answered != c.answered || refused != c.refused {
			t.Errorf("%s:\n exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q", name, exit, c.exit, answered, c.answered, refused, c.refused)
		}
	}
	if help := command.Help("demo", turn.Meta()); !strings.Contains(help, "  --machine, -m: where it is turned\n") {
		t.Errorf("the help does not say the letter:\n%s", help)
	}
}

type readInput struct {
	Follow string `json:"follow" call:"switch" short:"f" help:"keep answering"`
}

var read = call.Bind(call.Declaration[readInput, readInput]{
	Name:    "specimen.read",
	Summary: "Read what was written.",
	Example: "specimen read -f",
}, func(_ context.Context, in readInput) (readInput, error) {
	return in, nil
})

// invariant: a switch declared with a letter is written by either, never both; by its letter it takes no value
// either, and its help and usage say the letter.
func TestASwitchIsWrittenByItsLetterToo(t *testing.T) {
	usage := "command.bad-usage: demo specimen read [--follow|-f] [--json]"
	cases := map[string]struct {
		args     []string
		exit     failure.Exit
		answered string
		refused  string
	}{
		"by its letter":            {[]string{"specimen", "read", "-f"}, 0, `{"follow":"true"}` + "\n", ""},
		"by its name":              {[]string{"specimen", "read", "--follow"}, 0, `{"follow":"true"}` + "\n", ""},
		"both":                     {[]string{"specimen", "read", "-f", "--follow"}, 2, "", usage},
		"its letter takes no word": {[]string{"specimen", "read", "-f", "now"}, 2, "", usage},
	}
	for name, c := range cases {
		exit, answered, refused := command.Program{Name: "demo", Calls: []call.Handler{read}}.Told(context.Background(), c.args)
		if exit != c.exit || answered != c.answered || refused != c.refused {
			t.Errorf("%s:\n exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q", name, exit, c.exit, answered, c.answered, refused, c.refused)
		}
	}
	if help := command.Help("demo", read.Meta()); !strings.Contains(help, "  --follow, -f: keep answering\n") {
		t.Errorf("the help does not say the letter:\n%s", help)
	}
}

type holdInput struct {
	For   string `json:"for" call:"words" help:"how long"`
	Lid   string `json:"lid" call:"switch" help:"with the lid closed"`
	Voice string `json:"voice" call:"flag" help:"how it is said"`
}

var hold = call.Bind(call.Declaration[holdInput, holdInput]{
	Name:    "specimen.hold",
	Summary: "Hold a part for a while.",
	Example: "specimen hold until 18:00 --lid",
}, func(_ context.Context, in holdInput) (holdInput, error) {
	return in, nil
})

// invariant: the last argument may take every word left, joined by one space, a switch before or after them; usage
// and help say the words as they are typed.
func TestTheLastArgumentMayTakeEveryWordLeft(t *testing.T) {
	usage := "command.bad-usage: demo specimen hold <for...> [--lid] [--voice <voice>] [--json]"
	cases := map[string]struct {
		args     []string
		exit     failure.Exit
		answered string
		refused  string
	}{
		"one word":                   {[]string{"specimen", "hold", "4h", "--lid"}, 0, `{"for":"4h","lid":"true","voice":""}` + "\n", ""},
		"a switch before the words":  {[]string{"specimen", "hold", "--lid", "until", "18:00"}, 0, `{"for":"until 18:00","lid":"true","voice":""}` + "\n", ""},
		"a flag after the words":     {[]string{"specimen", "hold", "until", "18:00", "--voice", "low"}, 0, `{"for":"until 18:00","lid":"","voice":"low"}` + "\n", ""},
		"no words":                   {[]string{"specimen", "hold", "--lid"}, 2, "", usage},
		"a flag still takes a value": {[]string{"specimen", "hold", "4h", "--voice"}, 2, "", "command.bad-usage: specimen hold 4h --voice"},
	}
	for name, c := range cases {
		exit, answered, refused := command.Program{Name: "demo", Calls: []call.Handler{hold}}.Told(context.Background(), c.args)
		if exit != c.exit || answered != c.answered || refused != c.refused {
			t.Errorf("%s:\n exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q", name, exit, c.exit, answered, c.answered, refused, c.refused)
		}
	}
	if help := command.Help("demo", hold.Meta()); !strings.Contains(help, "  <for...>: how long\n") {
		t.Errorf("the help does not say the words:\n%s", help)
	}
}

type runInput struct {
	Machine string   `json:"machine" call:"argument" help:"where"`
	Command []string `json:"command" call:"words" help:"what runs"`
	Lid     string   `json:"lid" call:"switch" help:"with the lid closed"`
}

var run = call.Bind(call.Declaration[runInput, runInput]{
	Name:    "specimen.run",
	Summary: "Run a command somewhere.",
	Example: "specimen run dev -- uname -a",
}, func(_ context.Context, in runInput) (runInput, error) {
	return in, nil
})

// invariant: words held by a list are kept each as one word, never joined, a word with a space or a quote as it was
// typed; after a lone `--` every word is a word, one that opens with a dash included, never a flag.
func TestWordsHeldByAListAreKeptEachAsOneWord(t *testing.T) {
	cases := map[string]struct {
		args     []string
		exit     failure.Exit
		answered string
	}{
		"words":                     {[]string{"specimen", "run", "dev", "echo", "a b", "'c'"}, 0, `{"machine":"dev","command":["echo","a b","'c'"],"lid":""}` + "\n"},
		"after a lone double dash":  {[]string{"specimen", "run", "dev", "--lid", "--", "ls", "-la", "--color", "--"}, 0, `{"machine":"dev","command":["ls","-la","--color","--"],"lid":"true"}` + "\n"},
		"a semicolon is a word too": {[]string{"specimen", "run", "dev", "--", "true;", "rm", "-rf", "/"}, 0, `{"machine":"dev","command":["true;","rm","-rf","/"],"lid":""}` + "\n"},
		"no words":                  {[]string{"specimen", "run", "dev", "--"}, 2, ""},
	}
	for name, c := range cases {
		exit, answered, _ := command.Program{Name: "demo", Calls: []call.Handler{run}}.Told(context.Background(), c.args)
		if exit != c.exit || answered != c.answered {
			t.Errorf("%s:\n exit %d, want %d\n answered %q\n     want %q", name, exit, c.exit, answered, c.answered)
		}
	}
}

func TestTheWordsOfACommandNameTheCallAnAnswerReaches(t *testing.T) {
	program := command.Program{Name: "demo", Calls: []call.Handler{greet, status}, Excepted: map[string]string{"say hi": "specimen.greet", "gone": "specimen.gone"}}
	for _, c := range []struct {
		args  []string
		named string
		found bool
	}{
		{[]string{"say", "hi", "ada", "--voice", "loud"}, "specimen.greet", true},
		{[]string{"status", "--json"}, "engine.status", true},
		{[]string{"gone"}, "", false},
		{[]string{"--help"}, "", false},
	} {
		if named, found := program.Named(c.args); named != c.named || found != c.found {
			t.Errorf("%v names %q, %v; want %q, %v", c.args, named, found, c.named, c.found)
		}
	}
}

func TestACommandTheExceptionsNameIsTheCallTheyGiveIt(t *testing.T) {
	program := command.Program{Name: "demo", Calls: []call.Handler{greet, status}, Excepted: map[string]string{"hello": "specimen.greet", "say hi": "specimen.greet", "say": "engine.status", "engine status": "specimen.greet", "gone": "specimen.gone", "specimen": "engine.status"}}
	cases := map[string]struct {
		args     []string
		exit     failure.Exit
		answered string
		refused  string
	}{
		"a word the exceptions name":           {[]string{"hello", "ada"}, 0, `{"text":"hello ada","heard":[{"rank":1,"who":"ada"}]}` + "\n", ""},
		"two words the exceptions name":        {[]string{"say", "hi", "ada"}, 0, `{"text":"hello ada","heard":[{"rank":1,"who":"ada"}]}` + "\n", ""},
		"its call by its own name still":       {[]string{"specimen", "greet", "ada"}, 0, `{"text":"hello ada","heard":[{"rank":1,"who":"ada"}]}` + "\n", ""},
		"a noun the exceptions name, alone":    {[]string{"specimen"}, 0, `{"text":"open","heard":null}` + "\n", ""},
		"a word they do not name":              {[]string{"status"}, 0, `{"text":"open","heard":null}` + "\n", ""},
		"an exception whose call is not there": {[]string{"gone"}, 2, "", "command.unknown: gone"},
		"one word the exceptions name, alone":  {[]string{"say"}, 0, `{"text":"open","heard":null}` + "\n", ""},
		"two words named over their call":      {[]string{"engine", "status", "ada"}, 0, `{"text":"hello ada","heard":[{"rank":1,"who":"ada"}]}` + "\n", ""},
	}
	for name, c := range cases {
		exit, answered, refused := program.Told(context.Background(), c.args)
		if exit != c.exit || answered != c.answered || refused != c.refused {
			t.Errorf("%s:\n exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q", name, exit, c.exit, answered, c.answered, refused, c.refused)
		}
	}
}
