package command

import (
	"context"
	"encoding/json"
	"errors"
	"slices"
	"strings"
	"time"

	"spwn.sh/app/cli/application/gateway"
	life "spwn.sh/core/engine/engine/contract"
	"spwn.sh/core/kernel/call"
	kernel "spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/secret"
)

// value: the one use case of the command line: the words typed are asked of the engine, and each answer is handed
// to the output its reader takes; `--json` picks the data, and the rest is drawn.
type Run struct {
	// value: the name the program answers to, as its usage says it.
	Name    string
	Engine  gateway.Engine
	Desktop gateway.Desktop
	Drawn   gateway.Output
	Data    gateway.Output
	// value: what the command line says when the engine is not there, when it asked the desktop app to start, and
	// when the app could not be started.
	NotOpen, Opening, NotOpened gateway.Message
	// value: what answers a command declared `closed` when the engine is not there, and those commands, by their words.
	Alone  gateway.Engine
	Closed []string
	// value: the call the words typed name, by every call the program declares; and the folders this terminal
	// searches for a program, as its PATH holds them, which the doctor is sent to judge.
	Named func(words []string) (call string, found bool)
	Path  string
	// value: the terminal this command line runs in, as its configuration names it, which `use` keeps a machine
	// under; whether the words typed name a call that acts on a machine, and whether they give `--on`; and where the
	// machine `use` chose is said before the answer.
	Terminal string
	On       func(words []string) (acts, given bool)
	Header   gateway.Header
}

// value: the option every command takes that picks the output, and no call reads.
const asData = "--json"

// value: the status of a command interrupted, as `messages.yaml` lists it: nothing more is printed.
const interrupted = 130

// invariant: a command answers through one output, and exits with the status of what refused it: the status of the
// type of a failure, or the one of the message the command line says by itself. With the engine not there, a command
// declared `closed` is asked of what answers alone, and any other says that Spwn is not open. A command interrupted
// prints nothing more and exits 130.
func (r Run) Do(ctx context.Context, args []string) int {
	out := r.Drawn
	if slices.Contains(args, asData) {
		out = r.Data
		args = slices.DeleteFunc(slices.Clone(args), func(word string) bool { return word == asData })
	}
	if exit, asked := r.open(ctx, out, args); asked {
		return exit
	}
	args = r.terminal(r.judged(args))
	args, err := r.used(ctx, args)
	if err == nil {
		err = r.Engine.Ask(ctx, args, out.Answer)
	}
	if errors.Is(err, gateway.Closed) && r.Alone != nil && r.closed(args) {
		err = r.Alone.Ask(ctx, args, out.Answer)
	}
	switch {
	case ctx.Err() != nil:
		return interrupted
	case err == nil:
		return int(failure.ExitOK)
	case errors.Is(err, gateway.Closed):
		out.Refuse(gateway.Refusal{Code: r.NotOpen.ID, Type: r.NotOpen.ID, When: r.NotOpen.Says, Exit: r.NotOpen.Exit})
		return r.NotOpen.Exit
	}
	return refuse(out, err)
}

// invariant: `open` is read by the words, flags and help of every command, and asks no engine: it asks the desktop
// app to start, open or not, and the app starts the engine. It says so once the app was asked, and what refused it,
// screened, when it could not be started. Words that name no `open` are not asked here.
func (r Run) open(ctx context.Context, out gateway.Output, args []string) (int, bool) {
	var refused error
	program := kernel.Program{Name: r.Name, Calls: []call.Handler{call.Bind(life.OpenOf, func(ctx context.Context, in life.OpenInput) (life.NoInput, error) {
		refused = r.Desktop.Open(ctx, in.Background != "")
		return life.NoInput{}, nil
	})}}
	if named, found := program.Named(args); !found || named != life.OpenOf.Name {
		return 0, false
	}
	helped := false
	err := program.Answer(ctx, args, func(a kernel.Answer) {
		if a.Call == "" {
			helped = true
			out.Answer(gateway.Answer{Words: a.Words})
		}
	})
	switch {
	case err != nil:
		return refuse(out, err), true
	case helped:
		return int(failure.ExitOK), true
	case refused != nil:
		out.Refuse(gateway.Refusal{Code: r.NotOpened.ID, Type: string(failure.Failed), When: r.NotOpened.Says, Cause: secret.Kept(refused.Error()), Exit: r.NotOpened.Exit})
		return r.NotOpened.Exit, true
	}
	out.Answer(gateway.Answer{Words: r.Opening.Says + "\n"})
	return r.Opening.Exit, true
}

// invariant: the doctor judges the PATH of the terminal that asks it, never the one of the process that answers: the
// command line sends its own, unless the words already give one.
func (r Run) judged(args []string) []string {
	if r.Named == nil {
		return args
	}
	if named, found := r.Named(args); !found || named != life.DoctorOf.Name {
		return args
	}
	if slices.ContainsFunc(args, func(word string) bool { return word == "--path" || strings.HasPrefix(word, "--path=") }) {
		return args
	}
	return append(slices.Clone(args), "--path", r.Path)
}

// invariant: `use` keeps the machine of the terminal that types it: the command line sends its own, unless the words
// already give one, and sends none when its configuration names none.
func (r Run) terminal(args []string) []string {
	if r.Named == nil || r.Terminal == "" {
		return args
	}
	if named, found := r.Named(args); !found || named != life.UseOf.Name {
		return args
	}
	if slices.ContainsFunc(args, func(word string) bool { return word == "--terminal" || strings.HasPrefix(word, "--terminal=") }) {
		return args
	}
	return append(slices.Clone(args), "--terminal", r.Terminal)
}

// invariant: a command that acts on a machine and gives no `--on` runs where `use` pointed this terminal, and says so
// first, through the header, so the answer itself stays what it is without `use`; a terminal that chose none, one
// that came back to This Mac, or one with no name, runs on This Mac and says nothing. The machine chosen is named as `--on` would name it, so one
// that is gone is refused, and never answered for This Mac. What refuses the question refuses the command.
func (r Run) used(ctx context.Context, args []string) ([]string, error) {
	if r.On == nil || r.Terminal == "" || slices.Contains(args, "--help") {
		return args, nil
	}
	if acts, given := r.On(args); !acts || given {
		return args, nil
	}
	var answered any
	if err := r.Engine.Ask(ctx, []string{"use", "--terminal", r.Terminal}, func(a gateway.Answer) { answered = a.Document }); err != nil {
		return args, err
	}
	var chosen life.Used
	raw, err := json.Marshal(answered)
	if err == nil {
		err = json.Unmarshal(raw, &chosen)
	}
	if err != nil || chosen.Machine == "" || chosen.Machine == life.Here {
		return args, err
	}
	if r.Header != nil {
		since, _ := time.Parse(time.RFC3339, chosen.Since)
		r.Header.Working(chosen.Machine, since)
	}
	return append(slices.Clone(args), "--"+kernel.On, chosen.Machine), nil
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
	refusal := gateway.Refusal{Code: string(e.Mode.Code), Type: string(e.Mode.Type), Subject: secret.Kept(e.Subject), When: e.Mode.When, Repair: e.Mode.Repair, Exit: int(e.Mode.Type.Exit())}
	var declared *failure.Error
	switch {
	case e.Cause == nil:
	case errors.As(e.Cause, &declared):
		cause := refused(declared)
		refusal.Because, refusal.Cause = &cause, e.Said()
	default:
		refusal.Cause = e.Said()
	}
	return refusal
}
