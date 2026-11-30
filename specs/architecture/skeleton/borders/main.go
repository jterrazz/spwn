package main

import (
	"fmt"
	"os"
	"os/exec"

	"spwn.sh/specs/architecture/skeleton"
)

func main() {
	tree, err := skeleton.Load(os.DirFS("."))
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	crossed := 0
	fmt.Println("The rules, which read the tree:")
	for _, rule := range skeleton.Rules {
		violations := rule.Check(tree)
		verdict := "PASS"
		if len(violations) > 0 {
			verdict, crossed = "FAIL", crossed+1
		}
		fmt.Printf("%s  %s %s: %s\n", verdict, rule.ID, rule.Name, rule.Protects)
		for _, violation := range violations {
			fmt.Printf("      %s\n", violation)
		}
	}
	fmt.Println("\nThe proofs, which build the program and run it:")
	for _, proof := range skeleton.Proofs {
		verdict := "PASS"
		run := exec.Command("go", "test", "-count=1", "-run", "^("+proof.Test+"|"+proof.Bites+")$", proof.Package)
		if out, err := run.CombinedOutput(); err != nil {
			verdict, crossed = "FAIL", crossed+1
			fmt.Printf("%s", out)
		}
		fmt.Printf("%s  %s: %s\n      %s, and it bites: %s\n", verdict, proof.Name, proof.Protects, proof.Test, proof.Bites)
	}
	if crossed > 0 {
		os.Exit(1)
	}
}
