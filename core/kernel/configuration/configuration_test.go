package configuration_test

import (
	"testing"

	"spwn.sh/core/kernel/configuration"
)

type shape struct {
	Images string `json:"images" default:".spwn/images" help:"where images are kept"`
	Full   int    `json:"nearly-full" default:"10" help:"the free tenth"`
	Loud   bool   `json:"loud" default:"false" help:"whether it says more"`
	Token  string `json:"token" secret:"true" help:"what signs it in"`
}

var declared = configuration.Declare[shape]("depot", "How depot runs.")

func variables(set map[string]string) func(string) (string, bool) {
	return func(name string) (string, bool) {
		value, found := set[name]
		return value, found
	}
}

func TestAValueIsItsDefaultThenTheFileThenTheEnvironment(t *testing.T) {
	if err := declared.Sound(); err != nil {
		t.Fatal(err)
	}
	resolved, err := configuration.Resolve([]configuration.Section{declared}, configuration.Source{
		File:     map[string]map[string]string{"depot": {"images": "/file", "nearly-full": "20"}},
		Variable: variables(map[string]string{"SPWN_DEPOT_NEARLY_FULL": "30", "SPWN_DEPOT_TOKEN": "s3cret"}),
	})
	if err != nil {
		t.Fatal(err)
	}
	if got := configuration.Read[shape](resolved["depot"]); got != (shape{Images: "/file", Full: 30, Loud: false, Token: "s3cret"}) {
		t.Errorf("got %+v", got)
	}
	if shown := declared.Shown(resolved["depot"]); shown["token"] != "(set)" || shown["images"] != "/file" {
		t.Errorf("shown %v: a secret says that it is set, never what it is", shown)
	}
}

func TestAConfigurationThatIsWrongIsRefusedInASentenceThatNamesTheKey(t *testing.T) {
	for _, refused := range []struct {
		breaks string
		source configuration.Source
		says   string
	}{
		{"a number that is none", configuration.Source{Variable: variables(map[string]string{"SPWN_DEPOT_NEARLY_FULL": "lots"})},
			`configuration.refused: depot.nearly-full, from the variable SPWN_DEPOT_NEARLY_FULL: "lots" is not a number`},
		{"a key of the file nothing declares", configuration.Source{File: map[string]map[string]string{"depot": {"colour": "red"}}},
			"configuration.refused: the file sets `depot.colour`, a key its section does not declare"},
		{"a section of the file nothing declares", configuration.Source{File: map[string]map[string]string{"moon": {}}},
			"configuration.refused: the file has a section `moon`, which no unit of this build declares"},
	} {
		if _, err := configuration.Resolve([]configuration.Section{declared}, refused.source); err == nil || err.Error() != refused.says {
			t.Errorf("%s: got %v", refused.breaks, err)
		}
	}
}

func TestADeclarationIsWholeOrRefused(t *testing.T) {
	type leaking struct {
		Token string `json:"token" secret:"true" default:"hunter2" help:"what signs it in"`
	}
	type silent struct {
		Images string `json:"images"`
	}
	if err := configuration.Declare[leaking]("x", "X.").Sound(); err == nil || err.Error() != "x.token is a secret, and a secret has no default" {
		t.Errorf("a secret with a default: got %v", err)
	}
	if err := configuration.Declare[silent]("x", "X.").Sound(); err == nil {
		t.Error("a key with no sentence was accepted")
	}
}
