package specs_test

import (
	"context"
	"os"
	"path/filepath"
	"testing"

	"spwn.sh/core/engine/link/contract"
	"spwn.sh/core/engine/link/specs/linktest"
	"spwn.sh/core/kernel/call"
	machines "spwn.sh/core/machine/machine/contract"
)

// invariant: a paired Mac that asks `machines cp` over the link with an end on this Mac is refused as `link.local`
// before anything is read, dialed or written, whichever end it is and whether `--overwrite` is given; a copy between
// two machines of this Mac is answered to it; the same copy toward this Mac, asked at this Mac, runs as it always did.
func TestAPairedMacNeverCopiesAPathOfThisMac(t *testing.T) {
	here := copier(t)
	copies := func(c *copying) linktest.Option {
		return linktest.Option{Adds: []call.Handler{call.Bind(machines.Copy, c.copier.Copy)}}
	}
	a, b := linktest.New(t, "studio", "0.42.0", copies(copier(t))), linktest.New(t, "mini", "0.42.0", copies(here))
	a.Pair(t, b, "")
	b.Pair(t, a, "")
	ab, _, err, _ := linktest.Join(t, a, b)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(here.homes["build"], "notes.txt"), []byte("the far Mac's\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	var copied machines.Copied
	if err := a.Link.Ask(context.Background(), ab, machines.Copy.Name, machines.CopyInput{Source: "build:~/notes.txt", Destination: "lab:~/"}, &copied); err != nil || copied.Destination != "lab:~/notes.txt" {
		t.Fatalf("a copy between two machines of the far Mac = %+v, %v", copied, err)
	}
	holds(t, filepath.Join(here.homes["lab"], "notes.txt"), []byte("the far Mac's\n"))
	here.dialed = nil
	for _, input := range []string{
		`{"source":"build:~/notes.txt","destination":"` + report + `","overwrite":"true"}`,
		`{"source":"build:~/notes.txt","destination":"Documents/report.pdf","overwrite":"true"}`,
		`{"source":"` + report + `","destination":"build:~/"}`,
		`{"source":"report.pdf","destination":"lab:~/"}`,
	} {
		answer := a.Forge(b, a.Line, machines.Copy.Name, input)
		if answer.Failure == nil || answer.Failure.Code != string(contract.Local.Code) {
			t.Errorf("%s: %+v", input, answer)
		}
	}
	if len(here.dialed) != 0 {
		t.Fatalf("a copy refused to a paired Mac dialed %v", here.dialed)
	}
	if read, err := here.mac.Read(context.Background(), "Documents/report.pdf", 1<<10); err != nil || string(read.Bytes) != "the report\n" {
		t.Fatalf("a copy refused to a paired Mac left %q, %v", read.Bytes, err)
	}
	if _, err := here.copy("build:~/notes.txt", report, true); err != nil {
		t.Fatalf("the same copy asked at this Mac = %v", err)
	}
	if read, _ := here.mac.Read(context.Background(), "Documents/report.pdf", 1<<10); string(read.Bytes) != "the far Mac's\n" {
		t.Errorf("the copy asked at this Mac left %q", read.Bytes)
	}
}
