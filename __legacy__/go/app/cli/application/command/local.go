package command

import (
	"context"
	"slices"
	"strings"

	"spwn.sh/app/cli/application/gateway"
	life "spwn.sh/core/engine/engine/contract"
	"spwn.sh/core/kernel/call"
	kernel "spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/failure"
)

// invariant: `completion` and `preferences edit` are read by the words, flags and help of every command and ask no
// engine, so both work with Spwn closed. `completion` prints its script on the standard output and writes no file;
// a shell with no script is refused. `preferences edit` opens the owner's file in his editor, only with a person at
// this terminal, and is refused otherwise before anything runs; Spwn makes the folder of the file, closed to others,
// when it is missing, so the editor can save, and never the file, and an editor that
// ended in a failure has said why itself. Words that name neither are not asked here.
func (r Run) local(ctx context.Context, out gateway.Output, args []string) (int, bool) {
	var script string
	edited := int(failure.ExitOK)
	program := kernel.Program{Name: r.Name, Calls: []call.Handler{
		call.Bind(life.CompletionOf, func(ctx context.Context, in life.CompletionInput) (life.NoInput, error) {
			written, found := r.Shells.Script(in.Shell)
			if !found {
				return life.NoInput{}, life.NoShell.Of(in.Shell)
			}
			script = written
			return life.NoInput{}, nil
		}),
		call.Bind(life.EditOf, func(ctx context.Context, in life.NoInput) (life.NoInput, error) {
			if r.Preferences == "" {
				return life.NoInput{}, life.Homeless.Of("")
			}
			if r.Prepare != nil {
				if err := r.Prepare(ctx); err != nil {
					return life.NoInput{}, err
				}
			}
			exit, err := r.Seat.Edit(ctx, r.Editor, r.Preferences)
			if exit != 0 {
				edited = int(failure.Failed.Exit())
			}
			return life.NoInput{}, err
		}),
	}}
	named, found := program.Named(args)
	if !found {
		return 0, false
	}
	if named == life.EditOf.Name && !slices.ContainsFunc(args, helps) && (r.Seat == nil || !r.Seat.Here()) {
		out.Refuse(gateway.Refusal{Code: r.NeedsTerminal.ID, Type: string(failure.Refused), When: r.NeedsTerminal.Says, Exit: r.NeedsTerminal.Exit})
		return r.NeedsTerminal.Exit, true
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
	}
	if script != "" {
		out.Answer(gateway.Answer{Words: script})
	}
	return edited, true
}

// invariant: a call refused in a way a question answers, its input not given, asks the person at this terminal that
// input, once, by the help its call declares, and the call is asked again with it, as `init` on a Mac with no name
// asks its name. With no person here, nothing typed, or any other refusal, the refusal stands, and it names the
// option.
func (r Run) asked(err error, args []string) ([]string, bool) {
	if err == nil || r.Named == nil || r.Seat == nil || r.Inputs == nil {
		return nil, false
	}
	named, found := r.Named(args)
	if !found {
		return nil, false
	}
	refused := failure.From(err).Mode.Code
	at := slices.IndexFunc(r.Questions, func(q gateway.Question) bool { return q.Call == named && q.Refused.Code == refused })
	if at < 0 || given(args, r.Questions[at].Input) || !r.Seat.Here() {
		return nil, false
	}
	inputs := r.Inputs(named)
	input := slices.IndexFunc(inputs, func(in call.Input) bool { return in.Name == r.Questions[at].Input })
	if input < 0 {
		return nil, false
	}
	typed, failed := r.Seat.Ask(inputs[input])
	if failed != nil || typed == "" {
		return nil, false
	}
	return append(slices.Clone(args), "--"+inputs[input].Name, typed), true
}

// value: whether the words give an option, as two words or as one.
func given(args []string, option string) bool {
	return slices.ContainsFunc(args, func(word string) bool { return word == "--"+option || strings.HasPrefix(word, "--"+option+"=") })
}

// value: whether a word asks for the help of the command, which needs no person.
func helps(word string) bool {
	return word == "--help" || word == "-h"
}
