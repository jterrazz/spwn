package command

import (
	"context"
	"regexp"
	"time"

	"spwn.sh/app/cli/application/gateway"
	life "spwn.sh/core/engine/engine/contract"
	"spwn.sh/core/kernel/call"
	kernel "spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/failure"
)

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

// invariant: a command that runs in no terminal has no `use`: bare, it answers This Mac, where every command it types
// runs, and a machine named is refused before anything is read. Bare, `use` answers the machine the terminal uses,
// This Mac when it chose none. A machine named is kept as it is typed, This Mac as no machine, and is judged where it
// is used, as `--on` judges it; `-` takes the one used before, which the machine it leaves becomes in turn, and is
// refused when the terminal used no other. The choice is kept whole.
func (r Run) chose(ctx context.Context, machine string) (life.Used, error) {
	if !terminalName.MatchString(r.Terminal) {
		if machine == "" {
			return life.Used{Machine: life.Here}, nil
		}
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
	next := life.Choice{Machine: machine, Before: kept.Machine, Since: r.Now().UTC().Format(time.RFC3339)}
	if err := r.Uses.Write(ctx, r.Terminal, next); err != nil {
		return life.Used{}, err
	}
	return r.said(next, true), nil
}

// value: when a choice was made, in UTC; the zero time when it says no time RFC 3339 reads.
func chosenAt(choice life.Choice) time.Time {
	at, _ := time.Parse(time.RFC3339, choice.Since)
	return at.UTC()
}

// value: a choice as `use` says it: This Mac for no machine, and when it was chosen, empty for a terminal that chose
// none.
func (r Run) said(choice life.Choice, found bool) life.Used {
	used := life.Used{Terminal: r.Terminal, Machine: life.Here}
	if !found {
		return used
	}
	used.Before, used.Since = life.Here, chosenAt(choice).Format(time.RFC3339)
	if choice.Machine != "" {
		used.Machine = choice.Machine
	}
	if choice.Before != "" {
		used.Before = choice.Before
	}
	return used
}
