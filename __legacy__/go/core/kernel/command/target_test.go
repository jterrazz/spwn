package command_test

import (
	"context"
	"strings"
	"testing"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/command"
)

// value: one connection as the engine serves it: the line asked, and every line written back.
type served struct {
	asked *strings.Reader
	told  strings.Builder
}

func (s *served) Read(b []byte) (int, error)  { return s.asked.Read(b) }
func (s *served) Write(b []byte) (int, error) { return s.told.Write(b) }

// invariant: a face that names what a call is made on apart, as its target, and types a name to give the word, is
// held by the engine as the command line is: the target is placed in the input the call is made on, a call given it
// twice or given one it cannot take is refused, the name typed gives the word only when it is that target's, and a
// yes alone never gives the word of a call that asks a name.
func TestATargetAndTheNameTypedAreHeldByTheEngine(t *testing.T) {
	handlers := []call.Handler{erase, empty, status}
	for line, want := range map[string]string{
		`{"call":"specimen.erase","target":"letter","typed":"letter"}`:                           `{"answer":{"name":"letter"}}`,
		`{"call":"specimen.erase","target":"letter","typed":"parcel"}`:                           `"code":"confirmation.mismatch"`,
		`{"call":"specimen.erase","target":"letter"}`:                                            `"code":"confirmation.name-needed"`,
		`{"call":"specimen.erase","target":"letter","confirmed":true}`:                           `"code":"confirmation.name-needed"`,
		`{"call":"specimen.erase","target":"letter","input":{"name":"parcel"},"typed":"letter"}`: `"code":"command.two-targets"`,
		`{"call":"specimen.erase","target":"letter","input":{"name":"letter"},"typed":"letter"}`: `"code":"command.two-targets"`,
		`{"call":"engine.status","target":"letter"}`:                                             `"code":"command.no-target"`,
		`{"call":"specimen.empty","target":"ada","confirmed":true}`:                              `{"answer":{"text":"emptied ada","heard":null}}`,
		`{"call":"specimen.empty","target":"ada"}`:                                               `"code":"confirmation.needed"`,
	} {
		conn := &served{asked: strings.NewReader(line + "\n")}
		if err := command.Serve(context.Background(), conn, handlers); err != nil {
			t.Fatalf("%s: %v", line, err)
		}
		if told := conn.told.String(); !strings.Contains(told, want) {
			t.Errorf("%s:\n told %s\n want %s", line, told, want)
		}
	}
}
