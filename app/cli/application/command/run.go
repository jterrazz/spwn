package command

import (
	"context"
	"errors"
	"regexp"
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
	// under, and where it keeps it; whether the words typed name a call that acts on a machine, and whether they give
	// `--on`; where the machine `use` chose is said before the answer; and the clock a choice is dated by.
	Terminal string
	Uses     gateway.Uses
	On       func(words []string) (acts, given bool)
	Header   gateway.Header
	Now      func() time.Time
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
	if exit, asked := r.use(ctx, out, args); asked {
		return exit
	}
	args, machine, err := r.used(ctx, r.judged(args))
	answer := func(a gateway.Answer) {
		if a.Call != "" {
			a.Machine = machine
		}
		out.Answer(a)
	}
	if err == nil {
		err = r.Engine.Ask(ctx, args, answer)
	}
	if errors.Is(err, gateway.Closed) && r.Alone != nil && r.closed(args) {
		err = r.Alone.Ask(ctx, args, answer)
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

// value: a name a terminal is known by: a plain word, so the place its choice is kept never reaches outside its
// folder.
var terminalName = regexp.MustCompile(`^[A-Za-z0-9_-]{1,64}$`)

// value: the word `use` takes for the machine a terminal used before.
const back = "-"

// invariant: `use` is answered here and by no engine, open or not: it is the state of the terminal that types it,
// read by its words, its argument and its help as every command is. Words that name no `use` are not asked here.
func (r Run) use(ctx context.Context, out gateway.Output, args []string) (int, bool) {
	program := kernel.Program{Name: r.Name, Calls: []call.Handler{call.Bind(life.UseOf, func(ctx context.Context, in life.UseInput) (life.Used, error) {
		return r.chose(ctx, in.Machine)
	})}}
	if named, found := program.Named(args); !found || named != life.UseOf.Name {
		return 0, false
	}
	err := program.Answer(ctx, args, func(a kernel.Answer) {
		out.Answer(gateway.Answer{Call: a.Call, Document: a.Document, Words: a.Words})
	})
	if err != nil {
		return refuse(out, err), true
	}
	return int(failure.ExitOK), true
}

// invariant: a terminal with no name, or one that is no plain word, is refused before anything is read. Bare, `use`
// answers the machine the terminal uses, This Mac when it chose none. A machine named is kept as it is typed, This
// Mac as no machine, and is judged where it is used, as `--on` judges it; `-` takes the one used before, which the
// machine it leaves becomes in turn, and is refused when the terminal used no other. The choice is kept whole.
func (r Run) chose(ctx context.Context, machine string) (life.Used, error) {
	if !terminalName.MatchString(r.Terminal) {
		return life.Used{}, life.NoTerminal.Of(r.Terminal)
	}
	kept, found, err := r.Uses.Read(ctx, r.Terminal)
	if err != nil {
		return life.Used{}, err
	}
	if machine == "" {
		return r.said(kept, found), nil
	}
	if machine == back {
		if !found || kept.Machine == "" && kept.Before == "" {
			return life.Used{}, life.NoneBefore.Of(r.Terminal)
		}
		machine = kept.Before
	}
	if machine == life.Here {
		machine = ""
	}
	next := gateway.Choice{Machine: machine, Before: kept.Machine, Since: r.Now().UTC()}
	if err := r.Uses.Write(ctx, r.Terminal, next); err != nil {
		return life.Used{}, err
	}
	return r.said(next, true), nil
}

// value: a choice as `use` says it: This Mac for no machine, and when it was chosen, empty for a terminal that chose
// none.
func (r Run) said(choice gateway.Choice, found bool) life.Used {
	used := life.Used{Terminal: r.Terminal, Machine: life.Here}
	if !found {
		return used
	}
	used.Before, used.Since = life.Here, choice.Since.UTC().Format(time.RFC3339)
	if choice.Machine != "" {
		used.Machine = choice.Machine
	}
	if choice.Before != "" {
		used.Before = choice.Before
	}
	return used
}

// invariant: a command that acts on a machine and gives no `--on` nor `--all-machines` runs where `use` pointed this
// terminal, and says so first, through the header, so the answer itself stays what `--on` would print; a terminal
// that chose none, one that came back to This Mac, or one with no name, runs on This Mac and says nothing. The machine
// chosen is sent as `--on`, so one that is gone is refused as `--on` refuses it, and never answered for This Mac. A
// choice that cannot be read refuses the command. The machine the command line named, by `--on` or by `use`, is the
// one its answer names.
func (r Run) used(ctx context.Context, args []string) ([]string, string, error) {
	if r.On == nil || slices.Contains(args, "--help") {
		return args, "", nil
	}
	acts, given := r.On(args)
	switch {
	case !acts:
		return args, "", nil
	case given:
		return args, on(args), nil
	case r.Uses == nil || slices.Contains(args, "--all-machines") || !terminalName.MatchString(r.Terminal):
		return args, "", nil
	}
	choice, found, err := r.Uses.Read(ctx, r.Terminal)
	if err != nil || !found || choice.Machine == "" {
		return args, "", err
	}
	if r.Header != nil {
		r.Header.Working(choice.Machine, choice.Since)
	}
	return append(slices.Clone(args), "--"+kernel.On, choice.Machine), choice.Machine, nil
}

// value: the machine `--on` names in the words, given as two words or as one.
func on(args []string) string {
	for i, word := range args {
		if word == "--"+kernel.On && i+1 < len(args) {
			return args[i+1]
		}
		if value, given := strings.CutPrefix(word, "--"+kernel.On+"="); given {
			return value
		}
	}
	return ""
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
