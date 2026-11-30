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

func served(t *testing.T, handlers []call.Handler, line string) string {
	t.Helper()
	conn := &faceConn{asked: strings.NewReader(line + "\n")}
	if err := command.Serve(context.Background(), conn, handlers); err != nil {
		t.Fatal(err)
	}
	return strings.TrimSpace(conn.told.String())
}

// invariant: what a face that is not the command line sends is judged by the engine: the thing its button was made
// on fills the call's subject, or the machine it acts on; a name typed gives the word only when it is that thing's,
// and a yes never gives the word of a name.
func TestTheEngineJudgesTheNameAFaceTyped(t *testing.T) {
	handlers := []call.Handler{erase, empty, machined{tidy}}
	cases := map[string]struct{ line, told string }{
		"the name typed, made on it":                {`{"call":"specimen.erase","target":"letter","typed":"letter"}`, `{"answer":{"name":"letter"}}`},
		"the name typed, given as its input":        {`{"call":"specimen.erase","input":{"name":"letter"},"typed":"letter"}`, `{"answer":{"name":"letter"}}`},
		"another name typed":                        {`{"call":"specimen.erase","target":"letter","typed":"parcel"}`, `"code":"confirmation.mismatch"`},
		"a yes for a call that asks the name":       {`{"call":"specimen.erase","target":"letter","confirmed":true}`, `"code":"command.bad-usage"`},
		"no word for a call that asks the name":     {`{"call":"specimen.erase","target":"letter"}`, `"code":"confirmation.name-needed"`},
		"a thing and an input that differ":          {`{"call":"specimen.erase","input":{"name":"parcel"},"target":"letter","typed":"letter"}`, `"code":"call.bad-input"`},
		"a yes for a call that asks a yes":          {`{"call":"specimen.empty","input":{"name":"ada"},"confirmed":true}`, `"text":"emptied ada"`},
		"a name typed for a call that asks a yes":   {`{"call":"specimen.empty","input":{"name":"ada"},"typed":"ada"}`, `"code":"command.bad-usage"`},
		"a thing for a call made on nothing":        {`{"call":"specimen.empty","target":"ada","confirmed":true}`, `"code":"call.bad-input"`},
		"the machine typed for the erasing switch":  {`{"call":"specimen.tidy","input":{"name":"letter","remove":"true"},"target":"dev","typed":"dev"}`, `{"answer":{"name":"letter","remove":"true"}}`},
		"the thing typed for the erasing switch":    {`{"call":"specimen.tidy","input":{"name":"letter","remove":"true"},"target":"dev","typed":"letter"}`, `"code":"confirmation.mismatch"`},
		"a yes alone for the erasing switch":        {`{"call":"specimen.tidy","input":{"name":"letter","remove":"true"},"target":"dev","confirmed":true}`, `"code":"command.bad-usage"`},
		"a name typed on This Mac, for the core":    {`{"call":"specimen.tidy","input":{"name":"letter","remove":"true"},"typed":"macbook"}`, `"code":"confirmation.name-needed"`},
		"the machine made on, without the switch":   {`{"call":"specimen.tidy","input":{"name":"letter"},"target":"dev","confirmed":true}`, `{"answer":{"name":"letter","remove":""}}`},
		"the machine made on, an input given apart": {`{"call":"specimen.tidy","input":{"name":"letter","machine":"lab"},"target":"dev","confirmed":true}`, `"code":"call.bad-input"`},
	}
	for name, c := range cases {
		if told := served(t, handlers, c.line); !strings.Contains(told, c.told) {
			t.Errorf("%s: the engine wrote\n%s\nwant it to hold\n%s", name, told, c.told)
		}
	}
}
