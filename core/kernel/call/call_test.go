package call_test

import (
	"context"
	"encoding/json"
	"errors"
	"reflect"
	"testing"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
)

type greetInput struct {
	Name  string `json:"name" call:"argument" help:"who is greeted"`
	Voice string `json:"voice" call:"flag" help:"how loud"`
}

type greeting struct {
	Text string `json:"text"`
}

var nobody = failure.Mode{Code: "specimen.nobody", Type: failure.Refused, When: "no name was given", Repair: "name someone"}

var greet = call.Declaration[greetInput, greeting]{
	Name:    "specimen.greet",
	Summary: "Greet someone.",
	Example: "specimen greet ada",
	Errors:  []failure.Mode{nobody},
}

func greeter(fail error) call.Handler {
	return call.Bind(greet, func(_ context.Context, in greetInput) (greeting, error) {
		if fail != nil {
			return greeting{}, fail
		}
		return greeting{Text: "hello " + in.Name}, nil
	})
}

func TestTheInputsAreDerivedFromTheInputType(t *testing.T) {
	want := []call.Input{
		{Name: "name", Argument: true, Help: "who is greeted"},
		{Name: "voice", Argument: false, Help: "how loud"},
	}
	meta := greeter(nil).Meta()
	if !reflect.DeepEqual(meta.Inputs, want) {
		t.Errorf("got %+v, want %+v", meta.Inputs, want)
	}
	if meta.Brick() != "specimen" || meta.Verb() != "greet" {
		t.Errorf("got brick %q and verb %q", meta.Brick(), meta.Verb())
	}
}

func TestACallAnswersItsOutput(t *testing.T) {
	out, err := greeter(nil).Invoke(context.Background(), json.RawMessage(`{"name":"ada"}`), nil)
	if err != nil || out != (greeting{Text: "hello ada"}) {
		t.Errorf("got %+v, %v", out, err)
	}
}

func TestACallIsLocalUnlessItsDeclarationMarksItFar(t *testing.T) {
	if greeter(nil).Meta().Far {
		t.Error("a call no declaration marks is reached from afar")
	}
	far := greet
	far.Far = true
	if !call.Bind(far, func(context.Context, greetInput) (greeting, error) { return greeting{}, nil }).Meta().Far {
		t.Error("a call its declaration marks far is answered at this Mac alone")
	}
}

func TestACallFailsOnlyByAModeItDeclares(t *testing.T) {
	cases := map[string]struct {
		in   string
		fail error
		want failure.Code
	}{
		"a declared failure passes":      {`{"name":""}`, nobody.Of(""), nobody.Code},
		"an undeclared failure is named": {`{}`, failure.Unexpected.Of(""), call.Undeclared.Code},
		"a plain error is named":         {`{}`, errors.New("boom"), call.Undeclared.Code},
		"an unknown input is refused":    {`{"colour":"red"}`, nil, call.BadInput.Code},
	}
	for name, c := range cases {
		_, err := greeter(c.fail).Invoke(context.Background(), json.RawMessage(c.in), nil)
		if got := failure.From(err).Mode.Code; got != c.want {
			t.Errorf("%s: got %q, want %q", name, got, c.want)
		}
	}
}

type lettered struct {
	Machine string `json:"machine" call:"flag" short:"m" help:"where"`
}

type byLetter[In any] struct{ says string }

func (b byLetter[In]) bound(t *testing.T) {
	t.Helper()
	defer func() {
		if recover() == nil {
			t.Errorf("%s was bound", b.says)
		}
	}()
	call.Bind(call.Declaration[In, greeting]{Name: "specimen.turn"}, func(context.Context, In) (greeting, error) {
		return greeting{}, nil
	})
}

// invariant: a flag may be written by one small letter that no other input of the call and no command takes; any
// other letter is refused when the program is composed.
func TestALetterOfAFlagIsDerivedAndHeldAtComposition(t *testing.T) {
	inputs := call.Bind(call.Declaration[lettered, greeting]{Name: "specimen.turn"}, func(context.Context, lettered) (greeting, error) {
		return greeting{}, nil
	}).Meta().Inputs
	if want := []call.Input{{Name: "machine", Help: "where", Short: "m"}}; !reflect.DeepEqual(inputs, want) {
		t.Errorf("got %+v, want %+v", inputs, want)
	}
	byLetter[struct {
		Machine string `json:"machine" call:"argument" short:"m"`
	}]{"an argument written by a letter"}.bound(t)
	byLetter[struct {
		Machine string `json:"machine" call:"flag" short:"mm"`
	}]{"a flag written by two letters"}.bound(t)
	byLetter[struct {
		Machine string `json:"machine" call:"flag" short:"M"`
	}]{"a flag written by a capital"}.bound(t)
	byLetter[struct {
		Machine string `json:"machine" call:"flag" short:"h"`
	}]{"a flag written by the letter of the help"}.bound(t)
	byLetter[struct {
		Machine string `json:"machine" call:"flag" short:"m"`
		Mode    string `json:"mode" call:"flag" short:"m"`
	}]{"two flags written by one letter"}.bound(t)
}

type edited struct {
	Name string  `json:"name" call:"argument"`
	Team *string `json:"team" call:"flag"`
}

// invariant: a flag held by a pointer tells one given empty from one not given: nil when it is not there, and the
// empty text when it is given empty. An argument and a switch are always strings.
func TestAFlagHeldByAPointerTellsGivenEmptyFromNotGiven(t *testing.T) {
	var got []*string
	edit := call.Bind(call.Declaration[edited, greeting]{Name: "specimen.edit"}, func(_ context.Context, in edited) (greeting, error) {
		got = append(got, in.Team)
		return greeting{}, nil
	})
	if want := []call.Input{{Name: "name", Argument: true}, {Name: "team"}}; !reflect.DeepEqual(edit.Meta().Inputs, want) {
		t.Errorf("got %+v, want %+v", edit.Meta().Inputs, want)
	}
	for _, in := range []string{`{"name":"neo"}`, `{"name":"neo","team":""}`, `{"name":"neo","team":"core"}`} {
		if _, err := edit.Invoke(context.Background(), json.RawMessage(in), nil); err != nil {
			t.Fatal(err)
		}
	}
	if len(got) != 3 || got[0] != nil || got[1] == nil || *got[1] != "" || got[2] == nil || *got[2] != "core" {
		t.Errorf("got %v", got)
	}
	byLetter[struct {
		Name *string `json:"name" call:"argument"`
	}]{"an argument held by a pointer"}.bound(t)
	byLetter[struct {
		All *string `json:"all" call:"switch"`
	}]{"a switch held by a pointer"}.bound(t)
	byLetter[struct {
		Name *string `json:"name" call:"argument,optional"`
	}]{"an argument that may be left out held by a pointer"}.bound(t)
}

// invariant: a switch is a flag that holds no word, and the words are the last argument, which takes every word left;
// words with an argument after them are refused when the program is composed.
func TestASwitchAndTheWordsAreDerivedAndHeldAtComposition(t *testing.T) {
	inputs := call.Bind(call.Declaration[struct {
		Part string `json:"part" call:"argument"`
		For  string `json:"for" call:"words"`
		Lid  string `json:"lid" call:"switch"`
	}, greeting]{Name: "specimen.hold"}, func(context.Context, struct {
		Part string `json:"part" call:"argument"`
		For  string `json:"for" call:"words"`
		Lid  string `json:"lid" call:"switch"`
	}) (greeting, error) {
		return greeting{}, nil
	}).Meta().Inputs
	want := []call.Input{{Name: "part", Argument: true}, {Name: "for", Argument: true, Rest: true}, {Name: "lid", Switch: true}}
	if !reflect.DeepEqual(inputs, want) {
		t.Errorf("got %+v, want %+v", inputs, want)
	}
	byLetter[struct {
		For  string `json:"for" call:"words"`
		Part string `json:"part" call:"argument"`
	}]{"an argument after the words"}.bound(t)
}

// invariant: a brick of a space declares the machine its call acts on by `call:"on"`, typed `--on <machine>`; a
// second one, or one written by a letter, is refused when the program is composed.
func TestTheMachineACallActsOnIsDerivedAndHeldAtComposition(t *testing.T) {
	type placed struct {
		Machine string `json:"machine" call:"on" help:"the machine"`
		Name    string `json:"name" call:"argument"`
	}
	inputs := call.Bind(call.Declaration[placed, greeting]{Name: "specimen.place"}, func(context.Context, placed) (greeting, error) {
		return greeting{}, nil
	}).Meta().Inputs
	if want := []call.Input{{Name: "machine", On: true, Help: "the machine"}, {Name: "name", Argument: true}}; !reflect.DeepEqual(inputs, want) {
		t.Errorf("got %+v, want %+v", inputs, want)
	}
	byLetter[struct {
		Machine string `json:"machine" call:"on"`
		Other   string `json:"other" call:"on"`
	}]{"a second machine"}.bound(t)
	byLetter[struct {
		Machine string `json:"machine" call:"on" short:"o"`
	}]{"a machine written by a letter"}.bound(t)
}

// invariant: a plan that reads what is asks a call that has no plan and is answered; asked while planning, the
// same call is refused, since it has no plan to say.
func TestAPlanReadsWhatIsThroughACallWithNoPlan(t *testing.T) {
	router := &call.Router{}
	router.List(greeter(nil))
	planning := call.Planning(context.Background())
	if _, err := call.Ask(planning, router, greet, greetInput{Name: "ada"}); err == nil {
		t.Error("a call with no plan answered while planning")
	}
	read, err := call.Ask(call.Reading(planning), router, greet, greetInput{Name: "ada"})
	if err != nil || read.Text != "hello ada" || call.IsPlanning(call.Reading(planning)) {
		t.Errorf("read while planning: %+v, %v", read, err)
	}
}

func TestADeclarationNothingCanBeDerivedFromIsRefusedAtComposition(t *testing.T) {
	type counted struct {
		Times int `json:"times" call:"flag"`
	}
	defer func() {
		if recover() == nil {
			t.Error("an input that is not a string was bound")
		}
	}()
	call.Bind(call.Declaration[counted, greeting]{Name: "specimen.count"}, func(context.Context, counted) (greeting, error) {
		return greeting{}, nil
	})
}

// invariant: an argument may be left out only at the end: one that is required after one that may be left out is
// refused at composition, so a command never reads the second word as the first.
func TestOnlyTheLastArgumentsMayBeLeftOut(t *testing.T) {
	type copied struct {
		From string `json:"from" call:"argument"`
		To   string `json:"to" call:"argument,optional"`
	}
	meta := call.Bind(call.Declaration[copied, greeting]{Name: "specimen.copy"}, func(context.Context, copied) (greeting, error) {
		return greeting{}, nil
	}).Meta()
	want := []call.Input{{Name: "from", Argument: true}, {Name: "to", Argument: true, Optional: true}}
	if !reflect.DeepEqual(meta.Inputs, want) {
		t.Errorf("got %+v, want %+v", meta.Inputs, want)
	}
	type misplaced struct {
		From string `json:"from" call:"argument,optional"`
		To   string `json:"to" call:"argument"`
	}
	defer func() {
		if recover() == nil {
			t.Error("a required argument after one that may be left out was bound")
		}
	}()
	call.Bind(call.Declaration[misplaced, greeting]{Name: "specimen.misplaced"}, func(context.Context, misplaced) (greeting, error) {
		return greeting{}, nil
	})
}
