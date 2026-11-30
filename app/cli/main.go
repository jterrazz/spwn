package main

import (
	"context"
	_ "embed"
	"fmt"
	"os"
	"slices"

	"spwn.sh/app"
	"spwn.sh/app/cli/application/command"
	"spwn.sh/app/cli/infrastructure/outbound/data"
	"spwn.sh/app/cli/infrastructure/outbound/engine"
	"spwn.sh/app/cli/infrastructure/outbound/terminal"
	"spwn.sh/app/cli/presentation/presenter"
	held "spwn.sh/app/engine"
	"spwn.sh/core/kernel/call"
	kernel "spwn.sh/core/kernel/command"
)

//go:embed messages.yaml
var messages []byte

//go:embed commands.yaml
var commands []byte

func main() {
	composed, err := app.Compose()
	if err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}
	said, err := terminal.Messages(messages, app.Program)
	if err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}
	excepted, closed, err := terminal.Commands(commands)
	if err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}
	asData := data.JSON{Out: os.Stdout}
	run := command.Run{
		Engine:  engine.Socket{Program: kernel.Program{Name: app.Program, Calls: composed.Calls, Excepted: excepted}, Path: composed.Socket},
		Drawn:   &terminal.Drawn{Out: os.Stdout, Err: os.Stderr, Answers: terminal.Detect(os.Stdout), Refusals: terminal.Detect(os.Stderr), Present: presenter.Present, Data: asData, Said: said},
		Data:    asData,
		NotOpen: said["not-open"],
		Alone: engine.Alone{Name: app.Program, Excepted: excepted, Calls: composed.Calls, Recalled: composed.Recalled, Recall: func(ctx context.Context) ([]call.Handler, func(), error) {
			return held.Recall(ctx, composed.State, composed.Recall)
		}},
		Closed: closed,
	}
	args := os.Args[1:]
	if slices.Equal(args, []string{"internal", "engine"}) {
		process := held.Process{Calls: composed.Calls, State: composed.State, Held: os.Stdin, Remember: composed.Remember, Keep: composed.Keep}
		os.Exit(run.Tell(process.Run(context.Background())))
	}
	os.Exit(run.Do(context.Background(), args))
}
