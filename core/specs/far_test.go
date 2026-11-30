package specs_test

import (
	"context"
	"os"
	"path/filepath"
	"slices"
	"testing"

	"spwn.sh/core"
	sandboxes "spwn.sh/core/agent/sandbox/contract"
	links "spwn.sh/core/engine/link/contract"
	"spwn.sh/core/engine/link/specs/linktest"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/channel"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
	machines "spwn.sh/core/machine/machine/contract"
)

func code(err error) failure.Code {
	if err == nil {
		return ""
	}
	return failure.From(err).Mode.Code
}

// value: two Macs paired both ways on every channel, each a build of the specimen that also answers the core's calls
// named, as the program composes them; and the calls of the Mac that answers.
func linkedCore(t *testing.T, names ...string) (a, b *linktest.Mac, calls []call.Handler) {
	t.Helper()
	on := world(t)
	composed, err := core.Over(on.source, on.clock, on.world)
	if err != nil {
		t.Fatal(err)
	}
	t.Chdir(on.memory)
	folder, err := os.Open(on.memory)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = folder.Close() })
	closed, err := composed.Remember(context.Background(), int(folder.Fd()))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = closed() })
	for _, handler := range slices.Concat(composed.Calls, core.Agents(composed, nil, composed.Project)) {
		if slices.Contains(names, handler.Meta().Name) {
			calls = append(calls, handler)
		}
	}
	if len(calls) != len(names) {
		t.Fatalf("the core answers %d of the calls %v", len(calls), names)
	}
	a, b = linktest.New(t, "studio", "0.42.0", linktest.Option{Adds: calls}), linktest.New(t, "mini", "0.42.0", linktest.Option{Adds: calls})
	a.Pair(t, b, "")
	b.Pair(t, a, "")
	return a, b, calls
}

// invariant: the program's `machines cp`, asked by a paired Mac with an end on the Mac that answers, is refused as
// `link.local` before it runs, whichever end it is and whether `--overwrite` is given; a copy between two of that Mac's
// machines is served to it; the same copy asked at this Mac is not refused so.
func TestAPairedMacNeverCopiesAPathOfThisMac(t *testing.T) {
	a, b, calls := linkedCore(t, machines.Copy.Name)
	ab, _, err, _ := linktest.Join(t, a, b)
	if err != nil {
		t.Fatal(err)
	}
	var copied machines.Copied
	err = a.Link.Ask(context.Background(), ab, machines.Copy.Name, machines.CopyInput{Source: "dev:~/notes.txt", Destination: "lab:~/"}, &copied)
	if code(err) == links.Local.Code {
		t.Errorf("a copy between two machines of the far Mac is refused as %v", err)
	}
	for _, input := range []string{
		`{"source":"dev:~/notes.txt","destination":"/Users/someone/Documents/report.pdf","overwrite":"true"}`,
		`{"source":"dev:~/notes.txt","destination":"Documents/","overwrite":"true"}`,
		`{"source":"/Users/someone/Documents/report.pdf","destination":"dev:~/"}`,
		`{"source":"report.pdf","destination":"lab:~/"}`,
	} {
		answer := a.Forge(b, a.Line, machines.Copy.Name, input)
		if answer.Failure == nil || answer.Failure.Code != string(links.Local.Code) {
			t.Errorf("%s: %s", input, said(answer))
		}
	}
	_, err = calls[0].Invoke(context.Background(), []byte(`{"source":"dev:~/notes.txt","destination":"/Users/someone/Documents/"}`), nil)
	if code(err) == links.Local.Code {
		t.Errorf("a copy asked at this Mac is refused as %v", err)
	}
}

// invariant: the program's `sandboxes create`, asked by a paired Mac to share a folder with no machine named, a folder
// of the Mac that answers, is refused as `link.local` before any file is written; a sandbox that shares nothing is made
// for it; the same sandbox asked at this Mac is made as it always was.
func TestAPairedMacNeverSharesAFolderOfThisMac(t *testing.T) {
	a, b, calls := linkedCore(t, sandboxes.Create.Name)
	ab, _, err, _ := linktest.Join(t, a, b)
	if err != nil {
		t.Fatal(err)
	}
	made := func(file string) bool {
		_, err := os.Stat(file)
		return file != "" && err == nil
	}
	var bare sandboxes.Shown
	if err := a.Link.Ask(context.Background(), ab, sandboxes.Create.Name, sandboxes.CreateInput{Name: "bare"}, &bare); err != nil || !made(bare.File) {
		t.Fatalf("a sandbox that shares nothing, asked by a paired Mac: %+v, %v", bare, err)
	}
	home := filepath.Join(filepath.Dir(bare.File), "home.yaml")
	answer := a.Forge(b, a.Line, sandboxes.Create.Name, `{"name":"home","workspace":["/Users/someone"]}`)
	if answer.Failure == nil || answer.Failure.Code != string(links.Local.Code) {
		t.Errorf("a folder of this Mac shared for a paired Mac: %s", said(answer))
	}
	if made(home) {
		t.Fatal("a sandbox refused to a paired Mac was written")
	}
	if _, err := calls[0].Invoke(confirmation.Given(context.Background()), []byte(`{"name":"home","workspace":["/Users/someone"]}`), nil); err != nil || !made(home) {
		t.Errorf("the same sandbox asked at this Mac: %v, made %t", err, made(home))
	}
}

func said(answer channel.Answer) string {
	if answer.Failure == nil {
		return "answered " + string(answer.Document)
	}
	return answer.Failure.Code + ": " + answer.Failure.Says
}
