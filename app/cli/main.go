package main

import (
	"context"
	_ "embed"
	"errors"
	"fmt"
	"os"
	"os/signal"
	"slices"
	"time"

	"spwn.sh/app"
	"spwn.sh/app/cli/application/command"
	"spwn.sh/app/cli/application/gateway"
	"spwn.sh/app/cli/infrastructure/outbound/data"
	"spwn.sh/app/cli/infrastructure/outbound/desktop"
	"spwn.sh/app/cli/infrastructure/outbound/engine"
	"spwn.sh/app/cli/infrastructure/outbound/terminal"
	"spwn.sh/app/cli/infrastructure/outbound/uses"
	"spwn.sh/app/cli/presentation/presenter"
	held "spwn.sh/app/engine"
	"spwn.sh/core/engine/system"
	"spwn.sh/core/kernel/call"
	kernel "spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/configuration"
)

//go:embed messages.yaml
var messages []byte

//go:embed commands.yaml
var commands []byte

func main() {
	if slices.Equal(os.Args[1:], []string{"--version"}) {
		fmt.Println(configuration.Version)
		os.Exit(0)
	}
	if slices.Equal(os.Args[1:], []string{"internal", "root-plan"}) {
		if err := app.RootPlan(os.Stdin, os.Stdout); err != nil {
			fmt.Fprintln(os.Stderr, "error:", err)
			os.Exit(1)
		}
		os.Exit(0)
	}
	if slices.Equal(os.Args[1:], []string{"internal", "guest"}) {
		if err := app.Guest(context.Background(), os.Stdin, os.Stdout); err != nil {
			fmt.Fprintln(os.Stderr, "error:", err)
			os.Exit(1)
		}
		os.Exit(0)
	}
	said, err := terminal.Messages(messages, app.Program)
	if err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}
	asData := data.JSON{Out: os.Stdout}
	drawn := &terminal.Drawn{Out: os.Stdout, Err: os.Stderr, Answers: terminal.Detect(os.Stdout), Refusals: terminal.Detect(os.Stderr), Present: presenter.Present, Data: asData, Said: said}
	life, log := &held.Life{}, &held.Log{}
	at, bundle, _ := held.Installed(app.Inside)
	composed, err := app.Compose(life, log, at, bundle, held.Shipped())
	life.State, log.State = composed.State, composed.State
	if err != nil {
		os.Exit(command.Run{Drawn: drawn}.Tell(err))
	}
	excepted, closed, err := terminal.Commands(commands, composed.Bare)
	if err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}
	program := kernel.Program{Name: app.Program, Calls: composed.Calls, Excepted: excepted}
	typed, err := terminal.Typed(commands, program, composed.Parts)
	if err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}
	var asks []gateway.Question
	for _, q := range composed.Questions {
		asks = append(asks, gateway.Question{Call: q.Call, Refused: q.Refused, Input: q.Input})
	}
	sessions := system.Sessions()
	run := command.Run{
		Name:      app.Program,
		Engine:    engine.Socket{Program: kernel.Program{Name: app.Program, Calls: composed.Calls, Excepted: excepted}, Path: composed.Socket},
		Desktop:   desktop.Opener{Program: composed.CLI.Desktop, App: composed.CLI.App},
		Drawn:     drawn,
		Data:      asData,
		NotOpen:   said["not-open"],
		Opening:   said["opening"],
		NotOpened: said["not-opened"],
		Alone: engine.Alone{Name: app.Program, Excepted: excepted, Calls: composed.Calls, Recalled: composed.Recalled, Recall: func(ctx context.Context) ([]call.Handler, func(), error) {
			return held.Recall(ctx, composed.State, composed.Recall)
		}, Unheld: composed.Unheld},
		Closed:   closed,
		Named:    kernel.Program{Name: app.Program, Calls: composed.Calls, Excepted: excepted}.Named,
		Path:     composed.Path,
		Terminal: terminal.Named(composed.CLI.Terminal, sessions),
		Uses:     uses.Folder{Home: composed.Home, State: composed.State, Open: system.Folder, Placed: held.Placed, Gone: terminal.Gone(sessions)},
		On:       kernel.Program{Name: app.Program, Calls: composed.Calls, Excepted: excepted}.On,
		Header:   terminal.Header{Err: os.Stderr, Reader: terminal.Detect(os.Stderr), Said: said},
		Now:      time.Now,
		Shells:   terminal.Completion{Program: app.Program, Commands: typed},
		Seat: terminal.Seat{In: os.Stdin, Err: os.Stderr, Answers: terminal.Detect(os.Stdout), Refusals: terminal.Detect(os.Stderr),
			Door: system.Terminal(), Env: composed.Attended},
		Editor:        composed.Editor,
		Preferences:   composed.Preferences,
		Prepare:       composed.Prepare,
		NeedsTerminal: said["needs-terminal"],
		Questions:     asks,
		SSH:           "/usr/bin/ssh",
		Carry:         terminal.Carry,
		Reaches:       metas(composed.Calls),
		Inputs: func(name string) []call.Input {
			at := slices.IndexFunc(composed.Calls, func(h call.Handler) bool { return h.Meta().Name == name })
			if at < 0 {
				return nil
			}
			return composed.Calls[at].Meta().Inputs
		},
	}
	args := os.Args[1:]
	if slices.Equal(args, []string{"internal", "engine"}) {
		process := held.Process{Calls: composed.Calls, State: composed.State, Data: composed.Data, Held: os.Stdin, Life: life, Remember: composed.Remember, Keep: composed.Keep, Ended: composed.Ended, Forget: app.ForgetRoot, Open: composed.Open, End: composed.End, Agent: composed.Agent, Peer: app.Peer}
		ended := process.Run(context.Background())
		if errors.Is(ended, held.Again) {
			exit, err := process.Again(context.Background())
			if err == nil {
				os.Exit(exit)
			}
			ended = err
		}
		os.Exit(run.Tell(ended))
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt)
	if len(args) == 3 && args[0] == "internal" && args[1] == "pipe" {
		exit := run.Pipe(ctx, run.Drawn, args[2])
		stop()
		os.Exit(exit)
	}
	exit := run.Do(ctx, args)
	stop()
	os.Exit(exit)
}

// value: the declaration of every call the program composes, which the command line answers some of itself.
func metas(calls []call.Handler) []call.Meta {
	declared := make([]call.Meta, len(calls))
	for i, handler := range calls {
		declared[i] = handler.Meta()
	}
	return declared
}
