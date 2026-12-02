package main

import (
	"fmt"
	"os"
	"slices"

	"spwn.sh/app"
)

// invariant: the name of every call the oracle's program composes for its declarations alone, one a line and
// sorted, is the list the differential holds the port to; a program that does not compose prints its error and fails.
func main() {
	composed, err := app.Compose(nil, nil, "", "", nil)
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	names := make([]string, 0, len(composed.Calls))
	for _, handler := range composed.Calls {
		names = append(names, handler.Meta().Name)
	}
	slices.Sort(names)
	for _, name := range slices.Compact(names) {
		fmt.Println(name)
	}
}
