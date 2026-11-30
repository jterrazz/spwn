package example

import (
	"context"
	"embed"
	"encoding/json"
	"fmt"
	"strings"
	"time"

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
		Name:     "example",
		Summary:  "The smallest extension that gives one of everything.",
		Space:    extension.MachineSpace,
		Grants:   []extension.Grant{extension.RunOnMachine},
		Kinds:    []extension.Kind{extension.KindOf[greeting]("greeting", shipped)},
		Calls:    []extension.Call{extension.Bind(read, answer)},
		Commands: []extension.Command{{Call: read.Name, On: extension.OnMachine, Refuses: []string{"example.unanswered"}}},
		Keys:     []extension.Key{extension.KeyOf("example", plan)},
		Pages:    []extension.Page{{ID: "example", Title: "Example", Icon: extension.PlugIcon, Order: 7, Pattern: extension.Listing, Answers: read.Name, Blocks: drawn, Every: everywhere, Brief: greeted}},
		Checks:   []extension.Check{{Name: "welcomed", Read: welcomed}},
		Jobs:     []extension.Job{{Name: "greet", Run: greet}},

		Histories:     []extension.History{{Name: greetings, Description: "The greetings the specimen said on a machine.", Keeps: 2}},
		Configuration: extension.Configured[configured]("How the specimen runs."),
	}
}

// value: the presenter of the specimen: the answer of its call, folded into one notice.
func drawn(answer json.RawMessage) (extension.Document, error) {
	var answered note
	if err := json.Unmarshal(answer, &answered); err != nil {
		return extension.Document{}, err
	}
	return extension.Document{
		Says:   "The word of welcome of a machine.",
		Blocks: []extension.Block{extension.Notice{Title: "Welcome", Detail: answered.Answer, Tone: extension.Plain}},
	}, nil
}

// value: the presenter of the specimen over every machine: one row per machine, its word of welcome or why it has
// none.
func everywhere(scoped json.RawMessage) (extension.Document, error) {
	var answered extension.Scoped[note]
	if err := json.Unmarshal(scoped, &answered); err != nil {
		return extension.Document{}, err
	}
	rows := [][]extension.Cell{}
	for _, row := range answered.Rows {
		said := extension.Text{Text: "not read"}
		switch {
		case row.Answer != nil:
			said = extension.Text{Text: row.Answer.Answer}
		case row.Missed != nil:
			said = extension.Text{Quiet: true, Text: row.Missed.Why}
		}
		rows = append(rows, []extension.Cell{extension.Named{Label: row.Target, Mark: "blue", Opens: extension.MachinePlace(row.Target)}, said})
	}
	return extension.Document{
		Says:   "The word of welcome of every machine.",
		Blocks: []extension.Block{extension.Table{Title: "Welcome", Columns: []string{"Machine", "Word"}, None: "No machine is listed.", Rows: rows}},
	}, nil
}

const greetings = "greetings"

type moment struct {
	At string `json:"at"`
}

func greet(ctx context.Context, machine extension.Machine, at time.Time) error {
	return extension.Remember(ctx, machine, greetings, moment{At: at.UTC().Format(time.RFC3339)})
}

func greeted(ctx context.Context, machine extension.Machine) (string, error) {
	kept, err := extension.HistoryOf[moment](ctx, machine, greetings)
	if err != nil {
		return "", err
	}
	if len(kept) == 0 {
		return "never greeted", nil
	}
	return fmt.Sprintf("%d greetings kept, the last at %s", len(kept), kept[len(kept)-1].At), nil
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
	return []extension.Step{extension.Writes("say "+wanted, welcome)}, nil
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
