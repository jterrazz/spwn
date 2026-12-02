package command_test

import (
	"context"
	"encoding/json"
	"slices"
	"testing"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/failure"
)

// value: what a program answered to some words, as a face is handed it: each answer, the words of the machinery or
// the call with its document as JSON; then the failure, by its code and what it is about.
func asked(calls []call.Handler, args []string) (said []string, refused string) {
	err := command.Program{Name: "demo", Calls: calls}.Answer(context.Background(), args, func(a command.Answer) {
		if a.Words != "" {
			said = append(said, a.Words)
			return
		}
		raw, _ := json.Marshal(a.Document)
		said = append(said, a.Call+" "+string(raw))
	})
	if err != nil {
		e := failure.From(err)
		refused = string(e.Mode.Code) + ": " + e.Subject
	}
	return said, refused
}

// invariant: a face is handed what a command answers, and nothing is written: the documents of its call by name, the
// words of the machinery, or the failure.
func TestAProgramAnswersAndWritesNothing(t *testing.T) {
	cases := map[string]struct {
		args    []string
		said    []string
		refused string
	}{
		"the index":             {nil, []string{"demo <brick> <verb> <inputs> [--json] [--help]\n\n  specimen greet: Greet someone.\n  specimen tally: Count, and say so each time.\n"}, ""},
		"the help":              {[]string{"specimen", "greet", "--help"}, []string{help}, ""},
		"a document":            {[]string{"specimen", "greet", "ada", "--voice", "!"}, []string{`specimen.greet {"text":"hello ada!","heard":[{"rank":1,"who":"ada"}]}`}, ""},
		"a watch, at each turn": {[]string{"specimen", "tally"}, []string{`specimen.tally {"seen":1}`, `specimen.tally {"seen":2}`}, ""},
		"a declared failure":    {[]string{"specimen", "greet", ""}, nil, "specimen.nobody: "},
		"an unknown command":    {[]string{"specimen", "shout"}, nil, "command.unknown: specimen shout"},
		"a flag with no value":  {[]string{"specimen", "greet", "ada", "--voice"}, nil, "command.bad-usage: specimen greet ada --voice"},
	}
	for name, c := range cases {
		said, refused := asked([]call.Handler{greet, tally}, c.args)
		if !slices.Equal(said, c.said) || refused != c.refused {
			t.Errorf("%s:\n said %q\n want %q\n refused %q\n    want %q", name, said, c.said, refused, c.refused)
		}
	}
}
