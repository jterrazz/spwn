package command_test

import (
	"context"
	"encoding/json"
	"strings"
	"testing"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/confirmation"
)

// invariant: the engine alone matches the name typed. A face that says it matched one gives no word, a name the line
// carries is held against what the call reads, and an input key written in another case is read as the call reads
// it: the thing a name is typed for is the thing acted on, and an erasing switch is never taken on a yes.
func TestTheEngineAloneMatchesTheNameTyped(t *testing.T) {
	handlers := []call.Handler{erase, machined{tidy}}
	for line, want := range map[string]string{
		`{"call":"specimen.erase","target":"letter","named":true}`:                                            `"code":"confirmation.name-needed"`,
		`{"call":"specimen.erase","input":{"name":"letter"},"named":true,"confirmed":true}`:                   `"code":"confirmation.name-needed"`,
		`{"call":"specimen.erase","target":"letter","named":true,"typed":"parcel"}`:                           `"code":"confirmation.mismatch"`,
		`{"call":"specimen.erase","input":{"name":"parcel","Name":"letter"},"typed":"parcel"}`:                `"code":"confirmation.mismatch"`,
		`{"call":"specimen.erase","input":{"name":"letter","Name":"letter"},"typed":"letter"}`:                `{"answer":{"name":"letter"}}`,
		`{"call":"specimen.erase","target":"parcel","input":{"Name":"letter"},"typed":"parcel"}`:              `"code":"command.two-targets"`,
		`{"call":"specimen.tidy","input":{"name":"letter","machine":"dev","Remove":"true"},"confirmed":true}`: `"code":"confirmation.name-needed"`,
		`{"call":"specimen.tidy","input":{"name":"letter","machine":"dev","Remove":"true"},"typed":"dev"}`:    `{"answer":{"name":"letter","remove":"true"}}`,
		`{"call":"specimen.tidy","input":{"name":"letter","machine":"dev","Remove":"true"},"typed":"lab"}`:    `"code":"confirmation.mismatch"`,
	} {
		conn := &served{asked: strings.NewReader(line + "\n")}
		if err := command.Serve(context.Background(), conn, handlers); err != nil {
			t.Fatalf("%s: %v", line, err)
		}
		if told := conn.told.String(); !strings.Contains(told, want) {
			t.Errorf("%s:\n told %s\n want %s", line, told, want)
		}
	}
	if _, err := tidy.Invoke(confirmation.Given(context.Background()), json.RawMessage(`{"name":"letter","Remove":"true"}`), nil); err == nil || !strings.HasPrefix(err.Error(), "confirmation.name-needed") {
		t.Errorf("a yes erased by a switch written in another case: %v", err)
	}
}

// invariant: a name typed at the command line crosses the socket as the text typed, and is matched there again: the
// command answers the same in this process and across it.
func TestANameTypedAnswersTheSameAcrossTheSocket(t *testing.T) {
	handlers := []call.Handler{erase, machined{tidy}}
	for _, args := range [][]string{
		{"specimen", "erase", "letter", "--confirm", "letter"},
		{"specimen", "erase", "letter", "--confirm", "parcel"},
		{"specimen", "erase", "letter"},
		{"specimen", "tidy", "letter", "--on", "dev", "--remove", "--confirm", "dev"},
		{"specimen", "tidy", "letter", "--on", "dev", "--remove", "--confirm", "lab"},
		{"specimen", "tidy", "letter", "--on", "dev", "--yes"},
	} {
		here, there := handed(handlers, args), handed(across(handlers), args)
		if here != there {
			t.Errorf("%q:\n here  %s\n there %s", args, here, there)
		}
	}
}
