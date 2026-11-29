package main

import (
	"fmt"
	"os"

	"spwn.sh/specs/architecture/skeleton"
)

func main() {
	tree, err := skeleton.Load(os.DirFS("."))
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	crossed := 0
	for _, rule := range skeleton.Rules {
		violations := rule.Check(tree)
		verdict := "PASS"
		if len(violations) > 0 {
			verdict, crossed = "FAIL", crossed+1
		}
		fmt.Printf("%s  %s: %s\n", verdict, rule.Name, rule.Protects)
		for _, violation := range violations {
			fmt.Printf("      %s\n", violation)
		}
	}
	if crossed > 0 {
		os.Exit(1)
	}
}
