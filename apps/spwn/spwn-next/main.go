package main

import (
	"context"
	"fmt"
	"os"

	"spwn.sh/apps/spwn"
	"spwn.sh/core/kernel/command"
)

func main() {
	calls, err := spwn.Calls()
	if err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}
	program := command.Program{Name: spwn.Program, Calls: calls, Out: os.Stdout, Err: os.Stderr}
	os.Exit(int(program.Run(context.Background(), os.Args[1:])))
}
