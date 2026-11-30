package specs_test

import (
	"context"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/engine/system"
	"spwn.sh/core/engine/system/specs/fake"
	"spwn.sh/core/kernel/failure"
)

// invariant: signed code answers its team, read by `codesign` at its one path with an empty environment: a strict
// verification first, then the display of its signature.
func TestSignedCodeAnswersItsTeam(t *testing.T) {
	runner := &fake.Runner{Programs: map[string]fake.Program{fake.Codesign: fake.Signed(map[string]string{"/Applications/Spwn Next.app": "ABCDE12345"})}}
	team, err := system.Codesign(runner).Team(context.Background(), "/Applications/Spwn Next.app")
	if err != nil || team != "ABCDE12345" {
		t.Fatalf("answered %q, %v", team, err)
	}
	asked := runner.Asked()
	if len(asked) != 2 {
		t.Fatalf("ran %v, want a verification then a display", fake.Words(asked))
	}
	for i, want := range [][]string{{"--verify", "--strict", "/Applications/Spwn Next.app"}, {"--display", "--verbose=2", "/Applications/Spwn Next.app"}} {
		if asked[i].Program != fake.Codesign || !slices.Equal(asked[i].Args, want) || len(asked[i].Env) != 0 {
			t.Errorf("ran %s %q with %q, want %s %q with nothing", asked[i].Program, asked[i].Args, asked[i].Env, fake.Codesign, want)
		}
	}
}

// invariant: code not signed, signed with no team, or at a path that is not absolute and clean answers no team, and
// a path refused runs nothing.
func TestCodeWithNoTeamIsUnsigned(t *testing.T) {
	runner := &fake.Runner{Programs: map[string]fake.Program{fake.Codesign: fake.Signed(map[string]string{"/Applications/Adhoc.app": ""})}}
	signatures := system.Codesign(runner)
	for _, path := range []string{"/Applications/Plain.app", "/Applications/Adhoc.app"} {
		if team, err := signatures.Team(context.Background(), path); team != "" || failure.From(err).Mode.Code != "system.unsigned" {
			t.Errorf("%s answered %q, %v", path, team, err)
		}
	}
	ran := len(runner.Asked())
	for _, path := range []string{"Spwn Next.app", "-v", "/Applications/../Spwn Next.app", ""} {
		if _, err := signatures.Team(context.Background(), path); failure.From(err).Mode.Code != "system.unsigned" || !strings.Contains(err.Error(), "not an absolute and clean path") {
			t.Errorf("%q answered %v", path, err)
		}
	}
	if len(runner.Asked()) != ran {
		t.Errorf("codesign ran for a refused path: %v", fake.Words(runner.Asked()[ran:]))
	}
}
