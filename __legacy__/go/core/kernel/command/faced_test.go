package command_test

import (
	"bytes"
	"context"
	"strings"
	"testing"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/command"
)

// value: one connection a face asks on: the line it writes, and every line the engine writes back.
type faceConn struct {
	asked *strings.Reader
	told  bytes.Buffer
}

func (c *faceConn) Read(b []byte) (int, error)  { return c.asked.Read(b) }
func (c *faceConn) Write(b []byte) (int, error) { return c.told.Write(b) }

func faced(t *testing.T, handlers []call.Handler, line string) string {
	t.Helper()
	conn := &faceConn{asked: strings.NewReader(line + "\n")}
	if err := command.Serve(context.Background(), conn, handlers); err != nil {
		t.Fatal(err)
	}
	return strings.TrimSpace(conn.told.String())
}

// invariant: beside what a target holds, the engine judges the word a face sends for a call that names what it is
// made on in its input, and for a call whose switch makes it erase: a name typed gives the word only when it is the
// name the call destroys, the machine for the erasing switch, a yes alone never gives it, and a name typed never
// stands for the yes of a call that asks one.
func TestTheEngineJudgesTheNameAFaceTyped(t *testing.T) {
	handlers := []call.Handler{erase, empty, machined{tidy}}
	cases := map[string]struct{ line, told string }{
		"the name typed, given as its input":        {`{"call":"specimen.erase","input":{"name":"letter"},"typed":"letter"}`, `{"answer":{"name":"letter"}}`},
		"another name typed, given as its input":    {`{"call":"specimen.erase","input":{"name":"letter"},"typed":"parcel"}`, `"code":"confirmation.mismatch"`},
		"a yes for a name given as its input":       {`{"call":"specimen.erase","input":{"name":"letter"},"confirmed":true}`, `"code":"confirmation.name-needed"`},
		"a name typed for a call that asks a yes":   {`{"call":"specimen.empty","input":{"name":"ada"},"typed":"ada"}`, `"code":"confirmation.needed"`},
		"the machine typed for the erasing switch":  {`{"call":"specimen.tidy","input":{"name":"letter","remove":"true"},"target":"dev","typed":"dev"}`, `{"answer":{"name":"letter","remove":"true"}}`},
		"the thing typed for the erasing switch":    {`{"call":"specimen.tidy","input":{"name":"letter","remove":"true"},"target":"dev","typed":"letter"}`, `"code":"confirmation.mismatch"`},
		"a yes alone for the erasing switch":        {`{"call":"specimen.tidy","input":{"name":"letter","remove":"true"},"target":"dev","confirmed":true}`, `"code":"confirmation.name-needed"`},
		"the machine made on, without the switch":   {`{"call":"specimen.tidy","input":{"name":"letter"},"target":"dev","confirmed":true}`, `{"answer":{"name":"letter","remove":""}}`},
		"the machine made on, an input given apart": {`{"call":"specimen.tidy","input":{"name":"letter","machine":"lab"},"target":"dev","confirmed":true}`, `"code":"command.two-targets"`},
	}
	for name, c := range cases {
		if told := faced(t, handlers, c.line); !strings.Contains(told, c.told) {
			t.Errorf("%s: the engine wrote\n%s\nwant it to hold\n%s", name, told, c.told)
		}
	}
}
