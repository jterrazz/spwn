package specs_test

import (
	"context"
	"encoding/json"
	"strings"
	"testing"

	links "spwn.sh/core/engine/link/contract"
	"spwn.sh/core/engine/link/specs/linktest"
	"spwn.sh/core/kernel/call"
	"spwn.sh/primitives/board"
	boards "spwn.sh/primitives/board/contract"
	"spwn.sh/primitives/board/specs/fake"
)

// invariant: the board's calls, asked by a paired Mac with `--project`, a folder of the Mac that answers, are refused as
// `link.local` before anything is read or posted; with no project named they are served to it; the same post and read
// asked at this Mac open that folder as they always did.
func TestAPairedMacNeverNamesAProjectFolderOfThisMacToTheBoard(t *testing.T) {
	const project = "/proof/someone/site"
	calls := board.Compose(fake.NewFolders(project).Opens)
	adds := linktest.Option{Adds: calls}
	a, b := linktest.New(t, "studio", "0.42.0", adds), linktest.New(t, "mini", "0.42.0", adds)
	a.Pair(t, b, "")
	b.Pair(t, a, "")
	ab, _, err, _ := linktest.Join(t, a, b)
	if err != nil {
		t.Fatal(err)
	}
	var posted boards.Posted
	err = a.Link.Ask(context.Background(), ab, boards.Post.Name, boards.PostInput{Channel: "general", Text: "hello"}, &posted)
	if err == nil || !strings.Contains(err.Error(), string(boards.NoProject.Code)) {
		t.Errorf("a post with no project named, asked by a paired Mac, is served and finds no project in the engine's folder: %v", err)
	}
	for name, input := range map[string]string{
		boards.Post.Name: `{"channel":"general","text":"from far","project":"` + project + `"}`,
		boards.Read.Name: `{"channel":"general","project":"` + project + `"}`,
	} {
		answer := a.Forge(b, a.Line, name, input)
		if answer.Failure == nil || answer.Failure.Code != string(links.Local.Code) {
			t.Errorf("%s naming a folder of this Mac, asked by a paired Mac: %+v", name, answer)
		}
	}
	if _, err := invoked(calls, boards.Post.Name, `{"channel":"general","text":"from here","project":"`+project+`"}`); err != nil {
		t.Fatalf("a post asked at this Mac: %v", err)
	}
	read, err := invoked(calls, boards.Read.Name, `{"channel":"general","project":"`+project+`"}`)
	if thread, _ := read.(boards.Thread); err != nil || len(thread.Messages) != 1 || thread.Messages[0].Text != "from here" {
		t.Errorf("the board of the project, read at this Mac: %+v, %v; want the one post made here", read, err)
	}
}

func invoked(calls []call.Handler, name, input string) (any, error) {
	for _, handler := range calls {
		if handler.Meta().Name == name {
			var last any
			out, err := handler.Invoke(context.Background(), json.RawMessage(input), func(document any) { last = document })
			if out == nil {
				out = last
			}
			return out, err
		}
	}
	return nil, call.Unknown.Of(name)
}
