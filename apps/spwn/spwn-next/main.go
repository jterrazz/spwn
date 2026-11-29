package main

import (
	"context"
	"os"

	"spwn.sh/apps/spwn/composition"
	"spwn.sh/core/command"
)

func main() {
	program := command.Program{Name: composition.Program, Calls: composition.Calls(), Out: os.Stdout, Err: os.Stderr}
	os.Exit(int(program.Run(context.Background(), os.Args[1:])))
}
