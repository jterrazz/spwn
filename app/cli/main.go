package main

import (
	"context"
	_ "embed"
	"fmt"
	"os"

	"spwn.sh/app"
	"spwn.sh/app/cli/application/command"
	"spwn.sh/app/cli/infrastructure/outbound/data"
	"spwn.sh/app/cli/infrastructure/outbound/engine"
	"spwn.sh/app/cli/infrastructure/outbound/terminal"
	"spwn.sh/app/cli/presentation/presenter"
	kernel "spwn.sh/core/kernel/command"
)

//go:embed messages.yaml
var messages []byte

func main() {
	composed, err := app.Compose()
	if err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}
	said, err := terminal.Messages(messages)
	if err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}
	asData := data.JSON{Out: os.Stdout}
	run := command.Run{
		Engine:  engine.Local{Program: kernel.Program{Name: app.Program, Calls: composed.Calls}},
		Drawn:   &terminal.Drawn{Out: os.Stdout, Err: os.Stderr, Answers: terminal.Detect(os.Stdout), Refusals: terminal.Detect(os.Stderr), Present: presenter.Present, Data: asData, Said: said},
		Data:    asData,
		NotOpen: said["not-open"],
	}
	os.Exit(run.Do(context.Background(), os.Args[1:]))
}
