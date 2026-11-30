package main

import (
	"context"
	"fmt"
	"os"

	"spwn.sh/app"
	"spwn.sh/core/kernel/command"
)

func main() {
	composed, err := app.Compose()
	if err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}
	program := command.Program{Name: app.Program, Calls: composed.Calls, Out: os.Stdout, Err: os.Stderr}
	os.Exit(int(program.Run(context.Background(), os.Args[1:])))
}
