package main

import (
	"fmt"
	"os"
	"os/exec"

	"spwn.sh/specs/architecture/skeleton"
)

// invariant: the history of a range is judged by T-07, the one rule that reads commits: `go run
// ./specs/architecture/skeleton/rewrites <range>`, as `origin/rework/skeleton..HEAD`. It exits red on a finding.
func main() {
	if len(os.Args) != 2 {
		fmt.Fprintln(os.Stderr, "usage: rewrites <revision range>")
		os.Exit(2)
	}
	log, err := exec.Command("git", "log", "--name-only", "--format=%x1e%B%x1f", os.Args[1]).Output()
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(2)
	}
	tree := skeleton.Tree{History: skeleton.ParseHistory(string(log))}
	found := 0
	for _, rule := range skeleton.Rules {
		if rule.ID != "T-07" {
			continue
		}
		for _, line := range rule.Check(tree) {
			fmt.Println(line)
			found++
		}
	}
	if found > 0 {
		os.Exit(1)
	}
}
