package command

import (
	"context"
	"errors"
	"slices"
	"strings"

	"spwn.sh/app/cli/application/gateway"
	"spwn.sh/core/kernel/failure"
)

// value: the one use case of the command line: the words typed are asked of the engine, and each answer is handed
// to the output its reader takes; `--json` picks the data, and the rest is drawn.
type Run struct {
	Engine gateway.Engine
	Drawn  gateway.Output
	Data   gateway.Output
	// value: what the command line says when the engine is not there.
	NotOpen gateway.Message
	// value: what answers a command declared `closed` when the engine is not there, and those commands, by their words.
	Alone  gateway.Engine
	Closed []string
}

// value: the option every command takes that picks the output, and no call reads.
const asData = "--json"

// invariant: a command answers through one output, and exits with the status of what refused it: the status of the
// type of a failure, or the one of the message the command line says by itself. With the engine not there, a command
// declared `closed` is asked of what answers alone, and any other says that Spwn is not open.
func (r Run) Do(ctx context.Context, args []string) int {
	out := r.Drawn
	if slices.Contains(args, asData) {
		out = r.Data
		args = slices.DeleteFunc(slices.Clone(args), func(word string) bool { return word == asData })
	}
	err := r.Engine.Ask(ctx, args, out.Answer)
	if errors.Is(err, gateway.Closed) && r.Alone != nil && r.closed(args) {
		err = r.Alone.Ask(ctx, args, out.Answer)
	}
	switch {
	case err == nil:
		return int(failure.ExitOK)
	case errors.Is(err, gateway.Closed):
		out.Refuse(gateway.Refusal{Code: r.NotOpen.ID, Type: r.NotOpen.ID, When: r.NotOpen.Says, Exit: r.NotOpen.Exit})
		return r.NotOpen.Exit
	}
	return refuse(out, err)
}

// value: whether the words typed, before any flag, open with a command declared `closed`.
func (r Run) closed(args []string) bool {
	var words []string
	for _, word := range args {
		if strings.HasPrefix(word, "--") {
			break
		}
		words = append(words, word)
	}
	for named := min(2, len(words)); named > 0; named-- {
		if slices.Contains(r.Closed, strings.Join(words[:named], " ")) {
			return true
		}
	}
	return false
}

// invariant: a process of the program that ends before any command runs, the engine refused its socket, tells why
// as a command tells a refusal, drawn, and exits with its status; one that ends with nothing to tell exits 0.
func (r Run) Tell(err error) int {
	if err == nil {
		return int(failure.ExitOK)
	}
	return refuse(r.Drawn, err)
}

func refuse(out gateway.Output, err error) int {
	refusal := refused(failure.From(err))
	out.Refuse(refusal)
	return refusal.Exit
}

func refused(e *failure.Error) gateway.Refusal {
	refusal := gateway.Refusal{Code: string(e.Mode.Code), Type: string(e.Mode.Type), Subject: e.Subject, When: e.Mode.When, Repair: e.Mode.Repair, Exit: int(e.Mode.Type.Exit())}
	var declared *failure.Error
	switch {
	case e.Cause == nil:
	case errors.As(e.Cause, &declared):
		cause := refused(declared)
		refusal.Because, refusal.Cause = &cause, e.Cause.Error()
	default:
		refusal.Cause = e.Cause.Error()
	}
	return refusal
}
