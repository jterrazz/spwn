package specs_test

import (
	"context"
	"errors"
	"fmt"
	"path/filepath"
	"strings"
	"testing"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/primitives/board"
	"spwn.sh/primitives/board/contract"
	"spwn.sh/primitives/board/internal/domain"
	"spwn.sh/primitives/board/specs/fake"
)

type broken struct{}

func (broken) Append(context.Context, string, domain.Channel, string) error {
	return errors.New("the disk is on fire")
}

func (broken) Texts(context.Context, string, domain.Channel) ([]string, bool, error) {
	return nil, false, errors.New("the disk is on fire")
}

func (broken) Changed(ctx context.Context, _ string, _ domain.Channel) error {
	<-ctx.Done()
	return ctx.Err()
}

type outcome struct {
	call     string
	outcome  string
	calls    []call.Handler
	args     []string
	exit     failure.Exit
	answered string
	refused  string
}

// invariant: a read that follows answers the last messages, then each message posted after, once, numbered by its
// place in the channel and cut by no count, and ends with no failure when it is interrupted.
func TestAReadThatFollowsAnswersEachMessagePostedAfter(t *testing.T) {
	messages := fake.NewMessages("lab")
	ctx := context.Background()
	for _, text := range []string{"one", "two"} {
		if err := messages.Append(ctx, "lab", "general", text); err != nil {
			t.Fatal(err)
		}
	}
	var read call.Handler
	for _, handler := range board.Over(messages) {
		if handler.Meta().Name == "board.read" {
			read = handler
		}
	}
	if !read.Meta().Follows {
		t.Fatal("board.read is not declared as a call that follows")
	}
	following, interrupt := context.WithCancel(ctx)
	answers, ended := make(chan string, 8), make(chan error, 1)
	go func() {
		_, err := read.Invoke(following, []byte(`{"channel":"general","project":"lab","lines":"1","follow":"true"}`), func(document any) {
			thread := document.(contract.Thread)
			var said []string
			for _, message := range thread.Messages {
				said = append(said, fmt.Sprintf("%d %s", message.Number, message.Text))
			}
			answers <- strings.Join(said, ", ")
		})
		ended <- err
	}()
	if first := <-answers; first != "2 two" {
		t.Errorf("the first answer: got %q, want the last message alone", first)
	}
	for _, text := range []string{"three", "four"} {
		if err := messages.Append(ctx, "lab", "general", text); err != nil {
			t.Fatal(err)
		}
		if next := <-answers; !strings.HasSuffix(next, text) || strings.Contains(next, "two") {
			t.Errorf("after %q was posted: got %q, want it alone, numbered in the channel", text, next)
		}
	}
	interrupt()
	if err := <-ended; err != nil {
		t.Errorf("an interrupted follow failed: %v", err)
	}
}

// invariant: every declared outcome of every call of the board, once, through
// the command derived from its declaration, over the folder of a project. What
// the command answers is exact; `PROJECT` stands for the folder of the run.
func TestEveryDeclaredOutcomeOfTheBoard(t *testing.T) {
	project := t.TempDir()
	absent := filepath.Join(project, "absent")
	onDisk, onFire := board.Compose(fake.NewFolders(project).Opens), board.Over(broken{})
	outcomes := []outcome{
		{"board.read", "board.no-channel", onDisk, []string{"board", "read", "general", "--project", project}, 2, "", "board.no-channel: general"},
		{"board.post", "done", onDisk, []string{"board", "post", "general", "  the build is green ", "--project", project}, 0,
			`{"channel":"general","text":"the build is green"}` + "\n", ""},
		{"board.post", "done, a second time", onDisk, []string{"board", "post", "general", "ship it", "--project", project}, 0,
			`{"channel":"general","text":"ship it"}` + "\n", ""},
		{"board.read", "done", onDisk, []string{"board", "read", "general", "--project", project}, 0,
			`{"channel":"general","messages":[{"number":1,"text":"the build is green"},{"number":2,"text":"ship it"}]}` + "\n", ""},
		{"board.read", "done, the last one alone", onDisk, []string{"board", "read", "general", "--lines", "1", "--project", project}, 0,
			`{"channel":"general","messages":[{"number":2,"text":"ship it"}]}` + "\n", ""},
		{"board.read", "done, every message for 0", onDisk, []string{"board", "read", "general", "-n", "0", "--project", project}, 0,
			`{"channel":"general","messages":[{"number":1,"text":"the build is green"},{"number":2,"text":"ship it"}]}` + "\n", ""},
		{"board.read", "board.bad-lines", onDisk, []string{"board", "read", "general", "--lines", "many", "--project", project}, 2, "", "board.bad-lines: many"},
		{"board.post", "board.bad-channel", onDisk, []string{"board", "post", "../escape", "hello", "--project", project}, 2, "", "board.bad-channel: ../escape"},
		{"board.read", "board.bad-channel", onDisk, []string{"board", "read", "General", "--project", project}, 2, "", "board.bad-channel: General"},
		{"board.post", "board.empty-text", onDisk, []string{"board", "post", "general", "  ", "--project", project}, 2, "", "board.empty-text"},
		{"board.post", "board.no-project", onDisk, []string{"board", "post", "general", "hello", "--project", absent}, 2, "", "board.no-project: PROJECT/absent"},
		{"board.read", "board.no-project", onDisk, []string{"board", "read", "general", "--project", absent}, 2, "", "board.no-project: PROJECT/absent"},
		{"board.post", "board.store-failed", onFire, []string{"board", "post", "general", "hello", "--project", project}, 1, "", "board.store-failed: PROJECT: the disk is on fire"},
		{"board.read", "board.store-failed", onFire, []string{"board", "read", "general", "--project", project}, 1, "", "board.store-failed: PROJECT: the disk is on fire"},
	}
	proven := map[string]bool{}
	for _, o := range outcomes {
		exit, answered, refused := command.Program{Name: "spwn", Calls: o.calls}.Told(context.Background(), o.args)
		answered, refused = strings.ReplaceAll(answered, project, "PROJECT"), strings.ReplaceAll(refused, project, "PROJECT")
		if exit != o.exit || answered != o.answered || refused != o.refused {
			t.Errorf("%s, %s:\n exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q", o.call, o.outcome, exit, o.exit, answered, o.answered, refused, o.refused)
		}
		proven[o.call+" "+o.outcome] = true
	}
	for _, handler := range onDisk {
		meta := handler.Meta()
		if !proven[meta.Name+" done"] {
			t.Errorf("%s has no specification of its success", meta.Name)
		}
		for _, mode := range meta.Errors {
			if !proven[meta.Name+" "+string(mode.Code)] {
				t.Errorf("%s declares %s and no specification proves it", meta.Name, mode.Code)
			}
		}
	}
}
