package specs_test

import (
	"bytes"
	"context"
	"errors"
	"path/filepath"
	"strings"
	"testing"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/primitives/board"
	"spwn.sh/primitives/board/internal/domain"
)

type broken struct{}

func (broken) Append(string, domain.Channel, string) error {
	return errors.New("the disk is on fire")
}

func (broken) Texts(string, domain.Channel) ([]string, bool, error) {
	return nil, false, errors.New("the disk is on fire")
}

type outcome struct {
	call    string
	outcome string
	calls   []call.Handler
	args    []string
	exit    failure.Exit
	stdout  string
	stderr  string
}

// invariant: every declared outcome of every call of the board, once, through
// the command derived from its declaration, over a real project folder. The
// streams are exact; `PROJECT` stands for the folder of the run.
func TestEveryDeclaredOutcomeOfTheBoard(t *testing.T) {
	project := t.TempDir()
	absent := filepath.Join(project, "absent")
	onDisk, onFire := board.Compose(), board.Over(broken{})
	outcomes := []outcome{
		{"board.read", "board.no-channel", onDisk, []string{"board", "read", "general", "--project", project}, 2, "",
			"error: board.no-channel: general\n  nothing was ever posted to this channel of the project\n  repair: post to it first, or check the name and the --project folder\n"},
		{"board.post", "done", onDisk, []string{"board", "post", "general", "  the build is green ", "--project", project}, 0,
			"channel: general\ntext: the build is green\n", ""},
		{"board.post", "done, as a document", onDisk, []string{"board", "post", "general", "ship it", "--project", project, "--json"}, 0,
			`{"channel":"general","text":"ship it"}` + "\n", ""},
		{"board.read", "done", onDisk, []string{"board", "read", "general", "--project", project}, 0,
			"channel: general\n1  the build is green\n2  ship it\n", ""},
		{"board.read", "done, as a document", onDisk, []string{"board", "read", "general", "--project", project, "--json"}, 0,
			`{"channel":"general","messages":[{"number":1,"text":"the build is green"},{"number":2,"text":"ship it"}]}` + "\n", ""},
		{"board.post", "board.bad-channel", onDisk, []string{"board", "post", "../escape", "hello", "--project", project}, 2, "",
			"error: board.bad-channel: ../escape\n  the channel's name is not 1 to 63 lowercase letters, digits and dashes, a dash never first\n  repair: name it like `general` or `release-notes`\n"},
		{"board.read", "board.bad-channel", onDisk, []string{"board", "read", "General", "--project", project, "--json"}, 2,
			`{"error":{"code":"board.bad-channel","type":"refused","subject":"General","when":"the channel's name is not 1 to 63 lowercase letters, digits and dashes, a dash never first","repair":"name it like ` + "`general` or `release-notes`" + `"}}` + "\n", ""},
		{"board.post", "board.empty-text", onDisk, []string{"board", "post", "general", "  ", "--project", project}, 2, "",
			"error: board.empty-text\n  the message holds no visible character\n  repair: give the message as one quoted word after the channel\n"},
		{"board.post", "board.no-project", onDisk, []string{"board", "post", "general", "hello", "--project", absent}, 2, "",
			"error: board.no-project: PROJECT/absent\n  the project folder does not exist\n  repair: give an existing folder with --project, or run from inside the project\n"},
		{"board.read", "board.no-project", onDisk, []string{"board", "read", "general", "--project", absent}, 2, "",
			"error: board.no-project: PROJECT/absent\n  the project folder does not exist\n  repair: give an existing folder with --project, or run from inside the project\n"},
		{"board.post", "board.store-failed", onFire, []string{"board", "post", "general", "hello", "--project", project}, 1, "",
			"error: board.store-failed: PROJECT: the disk is on fire\n  the board's files could not be read or written\n  repair: check the rights of the project's `board/` folder, then run it again\n"},
		{"board.read", "board.store-failed", onFire, []string{"board", "read", "general", "--project", project}, 1, "",
			"error: board.store-failed: PROJECT: the disk is on fire\n  the board's files could not be read or written\n  repair: check the rights of the project's `board/` folder, then run it again\n"},
	}
	proven := map[string]bool{}
	for _, o := range outcomes {
		var stdout, stderr bytes.Buffer
		program := command.Program{Name: "spwn-next", Calls: o.calls, Out: &stdout, Err: &stderr}
		exit := program.Run(context.Background(), o.args)
		gotOut, gotErr := strings.ReplaceAll(stdout.String(), project, "PROJECT"), strings.ReplaceAll(stderr.String(), project, "PROJECT")
		if exit != o.exit || gotOut != o.stdout || gotErr != o.stderr {
			t.Errorf("%s, %s:\n exit %d, want %d\n stdout %q\n   want %q\n stderr %q\n   want %q", o.call, o.outcome, exit, o.exit, gotOut, o.stdout, gotErr, o.stderr)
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
