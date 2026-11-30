package main

import (
	"fmt"
	"os"
	"os/exec"

	"spwn.sh/specs/architecture/skeleton"
)

// value: the commits of the branch, which the gate judges: what the one trunk of the repository does not hold yet.
const branch = "origin/rework/skeleton..HEAD"

// value: the file that is the rule in a tree; a commit whose tree holds it was written after the rule.
const rule = "specs/architecture/skeleton/t07_goldens.go"

// invariant: the history of the branch is judged by T-07, the one rule that reads commits, and only from the commits
// whose own tree holds the rule: `go run ./specs/architecture/skeleton/rewrites`. No argument moves the range or turns
// the rule off. It exits red on a finding.
func main() {
	log, err := exec.Command("git", "log", "--name-only", "--format=%x1e%H%x1f%B%x1f", branch).Output()
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(2)
	}
	ruled := func(hash string) bool { return exec.Command("git", "cat-file", "-e", hash+":"+rule).Run() == nil }
	tree := skeleton.Tree{History: skeleton.ParseHistory(string(log), ruled)}
	found := 0
	for _, check := range skeleton.Rules {
		if check.ID != "T-07" {
			continue
		}
		for _, line := range check.Check(tree) {
			fmt.Println(line)
			found++
		}
	}
	if found > 0 {
		os.Exit(1)
	}
}
