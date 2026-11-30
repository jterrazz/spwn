package terminal

import (
	"bufio"
	"context"
	"fmt"
	"io"
	"os"
	"strings"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/call"
)

// value: the seat of the person at this terminal: its standard input, read as a person types it, its stream of
// refusals, where a question is asked, who reads each stream the command line writes, and the door an editor is run
// at the terminal through, with the environment of the owner it is handed.
type Seat struct {
	In                *os.File
	Err               io.Writer
	Answers, Refusals Reader
	Door              system.Attended
	Env               []string
}

func (s Seat) Here() bool {
	return s.Answers == Person && s.Refusals == Person && terminal(s.In)
}

// invariant: a question is the help of the input, then its name, on the stream of refusals; its answer is the line
// typed, its spaces cut.
func (s Seat) Ask(in call.Input) (string, error) {
	fmt.Fprint(s.Err, in.Help+"\n"+in.Name+": ")
	line, err := bufio.NewReader(s.In).ReadString('\n')
	if err != nil && line == "" {
		return "", err
	}
	return strings.TrimSpace(line), nil
}

// invariant: the editor is run by the shell, since `EDITOR` may carry its own words, with the file as its one
// argument and never inside the words of the shell, at this terminal through the door; Spwn writes nothing of the
// file.
func (s Seat) Edit(ctx context.Context, editor, file string) (int, error) {
	return s.Door.Attend(ctx, system.Command{Program: "/bin/sh", Args: []string{"-c", editor + ` "$1"`, "sh", file}, Env: s.Env})
}

// invariant: a session is the program run by its path, its words handed as they are, never through a shell, at this
// terminal through the door, its standard streams the command line's; its exit is the program's.
func (s Seat) Session(ctx context.Context, program string, args []string) (int, error) {
	return s.Door.Attend(ctx, system.Command{Program: program, Args: args, Env: s.Env})
}
