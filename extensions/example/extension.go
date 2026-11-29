package example

import (
	"context"
	"embed"
	"errors"
	"strings"

	"spwn.sh/core/extension"
)

//go:embed store
var shipped embed.FS

type greeting struct {
	Name string `json:"name"`
	Says string `json:"says"`
}

type note struct {
	Machine  string `json:"machine"`
	Greeting string `json:"greeting"`
	Answer   string `json:"answer"`
	Word     string `json:"word"`
}

type configured struct {
	Word  string `json:"word" default:"welcome" help:"the word the specimen says beside the machine's own"`
	Token string `json:"token" secret:"true" help:"a secret the specimen holds and never shows"`
}

type noInput struct{}

var unanswered = extension.Mode{
	Code:   "example.unanswered",
	Type:   extension.Failed,
	When:   "the machine did not answer the specimen",
	Repair: "check that the machine is running, then read again",
}

var read = extension.Declaration[noInput, note]{
	Name:    "example.read",
	Summary: "Read the word of welcome of a machine, beside the greeting the specimen ships.",
	Example: "example read dev",
	Errors:  []extension.Mode{unanswered},
}

var welcome = []string{"motd"}

// value: the specimen: one contribution to every concept of the API, as small as each can be. The proofs of the core
// and of the hosts are run on it, so that none of them names an extension a program ships.
func Extension() extension.Extension {
	return extension.Extension{
		Name:    "example",
		Summary: "The smallest extension that gives one of everything.",
		Grants:  []extension.Grant{extension.RunOnMachine},
		Kinds:   []extension.Kind{extension.KindOf[greeting]("greeting", shipped)},
		Calls:   []extension.Call{extension.Bind(read, answer)},
		Keys:    []extension.Key{extension.KeyOf("example", plan)},
		Settings: []extension.Setting{{
			Name:    "example-mode",
			Summary: "Whether the machine says its word of welcome.",
			Set:     mode,
			Undo:    []extension.Step{{Does: "say it one last time", Run: welcome}},
		}},
		Tabs:   []extension.Tab{{ID: "example", Title: "Example", Answers: read.Name, Display: "example"}},
		Checks: []extension.Check{{Name: "welcomed", Read: welcomed}},

		Configuration: extension.Configured[configured]("How the specimen runs."),
	}
}

func answer(ctx context.Context, machine extension.Machine, _ noInput) (note, error) {
	greetings, err := extension.EntriesOf[greeting](ctx, machine, "greeting")
	if err != nil {
		return note{}, unanswered.Because(machine.Name(), err)
	}
	ran, err := machine.Run(ctx, welcome...)
	if err != nil {
		return note{}, unanswered.Because(machine.Name(), err)
	}
	answered := note{Machine: machine.Name(), Answer: strings.TrimSpace(ran.Output), Word: extension.ConfigurationOf[configured](machine).Word}
	if len(greetings) > 0 {
		answered.Greeting = greetings[0].Says
	}
	return answered, nil
}

func plan(_ context.Context, _ extension.Machine, wanted string) ([]extension.Step, error) {
	if wanted == "" {
		return nil, nil
	}
	return []extension.Step{{Does: "say " + wanted, Run: welcome}}, nil
}

func mode(value string) ([]extension.Step, error) {
	if value != "on" {
		return nil, errors.New("it is `on`")
	}
	return []extension.Step{{Does: "say the word of welcome", Run: welcome}}, nil
}

func welcomed(ctx context.Context, machine extension.Machine) ([]extension.Finding, error) {
	ran, err := machine.Run(ctx, welcome...)
	if err != nil {
		return nil, err
	}
	if ran.Exit != 0 {
		return []extension.Finding{{Says: machine.Name() + " has no word of welcome", Repair: "give it a `motd`"}}, nil
	}
	return nil, nil
}
