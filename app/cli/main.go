package main

import (
	"context"
	_ "embed"
	"errors"
	"fmt"
	"os"
	"slices"

	"spwn.sh/app"
	"spwn.sh/app/cli/application/command"
	"spwn.sh/app/cli/infrastructure/outbound/data"
	"spwn.sh/app/cli/infrastructure/outbound/desktop"
	"spwn.sh/app/cli/infrastructure/outbound/engine"
	"spwn.sh/app/cli/infrastructure/outbound/terminal"
	"spwn.sh/app/cli/presentation/presenter"
	held "spwn.sh/app/engine"
	kernel "spwn.sh/core/kernel/command"
)

//go:embed messages.yaml
var messages []byte

func main() {
	life, log := &held.Life{}, &held.Log{}
	composed, err := app.Compose(life, log)
	life.State, log.State = composed.State, composed.State
	if err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}
	said, err := terminal.Messages(messages, app.Program)
	if err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}
	asData := data.JSON{Out: os.Stdout}
	run := command.Run{
		Engine:    engine.Socket{Program: kernel.Program{Name: app.Program, Calls: composed.Calls}, Path: composed.Socket, Alone: composed.Alone},
		Desktop:   desktop.Opener{Program: composed.CLI.Desktop, App: composed.CLI.App},
		Drawn:     &terminal.Drawn{Out: os.Stdout, Err: os.Stderr, Answers: terminal.Detect(os.Stdout), Refusals: terminal.Detect(os.Stderr), Present: presenter.Present, Data: asData, Said: said},
		Data:      asData,
		NotOpen:   said["not-open"],
		Opening:   said["opening"],
		NotOpened: said["not-opened"],
	}
	args := os.Args[1:]
	if slices.Equal(args, []string{"internal", "engine"}) {
		process := held.Process{Calls: composed.Calls, State: composed.State, Held: os.Stdin, Life: life}
		ended := process.Run(context.Background())
		if errors.Is(ended, held.Again) {
			ended = held.Restart()
		}
		os.Exit(run.Tell(ended))
	}
	os.Exit(run.Do(context.Background(), args))
}
