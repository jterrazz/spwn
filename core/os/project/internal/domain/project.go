package domain

import (
	"crypto/sha256"
	"encoding/hex"
	"maps"
	"path"
	"regexp"
	"slices"
	"strings"

	"spwn.sh/core/os/project/contract"
)

// value: what a project's file declares, as it was read: its name, and the harness its agents think with. It names no
// agent: each one is declared by its own file, `agents/<name>.yaml`, which the Agent space owns.
type Declared struct {
	Name    string
	Harness string
}

// value: one file a harness writes in an agent's run folder, by its path in that folder.
type File struct {
	Path string
	Data []byte
}

// value: the folder of the project's state no file of it tracks, and the record of what apply wrote, in it.
const (
	State  = ".spwn"
	Record = State + "/applied.json"
)

// value: the mode of every file an apply writes.
const Mode = 0o644

var named = regexp.MustCompile(`^[a-z0-9][a-z0-9-]*$`)

// invariant: a name of a project or of an agent is lowercase letters, digits and dashes, a letter or a digit first.
func Valid(name string) bool {
	return named.MatchString(name)
}

// value: the harnesses this build renders an agent for, in the order a person reads them.
func Harnesses() []string {
	return []string{"claude-code", "codex"}
}

// value: the folder of a project that holds its agents, each one a file and the folder beside it.
const Agents = "agents"

func Prompt(agent string) string { return Agents + "/" + agent + "/SOUL.md" }

// value: the file an agent is declared by, below its project's folder.
func Entry(agent string) string { return Agents + "/" + agent + ".yaml" }

// invariant: the agents of a project are the files of its agents' folder named `<name>.yaml`, by that name, in the
// order of their names; a hidden file is none, and the project reads no line of one: what an agent says of itself is
// the Agent space's.
func AgentsOf(names []string) []string {
	agents := []string{}
	for _, name := range names {
		if agent, isEntry := strings.CutSuffix(name, ".yaml"); isEntry && !strings.HasPrefix(name, ".") {
			agents = append(agents, agent)
		}
	}
	slices.Sort(agents)
	return agents
}

func RunFolder(agent string) string { return State + "/agents/" + agent }

// invariant: the one path an apply reads, writes or removes, whatever its record says: a clean path below one agent's
// run folder, never the folder itself.
func InRunFolder(p string) bool {
	rest, ok := strings.CutPrefix(p, State+"/agents/")
	agent, file, _ := strings.Cut(rest, "/")
	return ok && path.Clean(p) == p && Valid(agent) && file != "" && file != "." && !strings.HasPrefix(file, "../") && file != ".."
}

func AgentOf(p string) string {
	rest, _ := strings.CutPrefix(p, State+"/agents/")
	agent, _, _ := strings.Cut(rest, "/")
	return agent
}

// value: the harness the agents of a project think with: its own, else the starter's.
func HarnessOf(declared Declared) string {
	if declared.Harness != "" {
		return declared.Harness
	}
	return contract.Starter
}

// invariant: the rules of a project, each found once, in the order of its agents' names: a name that is not one, a
// harness this build does not render, an agent with no prompt block it; a project with no agent is advice.
func Rules(declared Declared, agents []string, prompted func(agent string) bool) []contract.Issue {
	issues := []contract.Issue{}
	if !Valid(declared.Name) {
		issues = append(issues, contract.Issue{Path: contract.File + "#name", Says: "the name " + quoted(declared.Name) + " is not a project's name", Repair: contract.BadName.When, Blocks: true})
	}
	if declared.Harness != "" && !slices.Contains(Harnesses(), declared.Harness) {
		issues = append(issues, unknown(contract.File+"#harness", declared.Harness))
	}
	if len(agents) == 0 {
		issues = append(issues, contract.Issue{Path: Agents, Says: "the project has no agent's file, so an apply writes nothing", Repair: "make one with `spwn agents create <name>`, its prompt in agents/<name>/SOUL.md"})
	}
	for _, agent := range agents {
		if !Valid(agent) {
			issues = append(issues, contract.Issue{Path: Entry(agent), Says: "the agent " + quoted(agent) + " has no agent's name", Repair: "name it like `neo` or `reviewer`: lowercase letters, digits and dashes", Blocks: true})
			continue
		}
		if !prompted(agent) {
			issues = append(issues, contract.Issue{Path: Prompt(agent), Says: "the agent " + agent + " has no prompt", Repair: "write who the agent is in " + Prompt(agent), Blocks: true})
		}
	}
	return issues
}

func unknown(key, harness string) contract.Issue {
	return contract.Issue{Path: key, Says: "this build renders no agent for the harness " + quoted(harness), Repair: "name one of " + strings.Join(Harnesses(), ", "), Blocks: true}
}

func quoted(word string) string { return "`" + word + "`" }

func Blocked(issues []contract.Issue) bool {
	return slices.ContainsFunc(issues, func(issue contract.Issue) bool { return issue.Blocks })
}

// invariant: what a harness writes in an agent's run folder is read from the agent's prompt alone, the same bytes for
// the same prompt: claude-code reads CLAUDE.md, codex reads AGENTS.md.
func Render(harness string, prompt []byte) []File {
	switch harness {
	case "codex":
		return []File{{Path: "AGENTS.md", Data: prompt}}
	}
	return []File{{Path: "CLAUDE.md", Data: prompt}}
}

// value: the sum of a file's bytes, as the door of the files sees it.
func Sum(data []byte) string {
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:])
}

// value: what one path of a plan holds now: whether it is there and the sum of its bytes.
type Held struct {
	There bool
	Sum   string
}

type Changes struct {
	Adds, Overwrites, Removes []contract.Change
	// value: the record an apply keeps once every change is made: each rendered path with its sum.
	Next map[string]string
}

// invariant: the changes that make each run folder what its harness renders. A path held as rendered is no change; one
// not there is an add; one that differs is an overwrite, by hand when the record does not hold what is there. A path
// the record holds that is no longer rendered is removed, by hand when it changed since, and forgotten when already
// gone. A path of the record outside a run folder is never read nor touched.
func ChangesOf(rendered map[string][]byte, record map[string]string, disk map[string]Held) Changes {
	changes := Changes{Adds: []contract.Change{}, Overwrites: []contract.Change{}, Removes: []contract.Change{}, Next: map[string]string{}}
	for _, p := range slices.Sorted(maps.Keys(rendered)) {
		want := Sum(rendered[p])
		changes.Next[p] = want
		held := disk[p]
		switch {
		case !held.There:
			changes.Adds = append(changes.Adds, contract.Change{Agent: AgentOf(p), Path: p})
		case held.Sum != want:
			changes.Overwrites = append(changes.Overwrites, contract.Change{Agent: AgentOf(p), Path: p, ByHand: record[p] != held.Sum})
		}
	}
	for _, p := range slices.Sorted(maps.Keys(record)) {
		if _, kept := rendered[p]; kept || !InRunFolder(p) || !disk[p].There {
			continue
		}
		changes.Removes = append(changes.Removes, contract.Change{Agent: AgentOf(p), Path: p, ByHand: disk[p].Sum != record[p]})
	}
	return changes
}

// value: every path a plan reads on disk: each one rendered, and each one of the record that is in a run folder.
func Paths(rendered map[string][]byte, record map[string]string) []string {
	var paths []string
	for p := range rendered {
		paths = append(paths, p)
	}
	for p := range record {
		if InRunFolder(p) {
			paths = append(paths, p)
		}
	}
	slices.Sort(paths)
	return slices.Compact(paths)
}

// value: the files a new project is made of, by their path in its folder: its file, its starter agent's file and
// prompt, and the line that keeps its state out of the repository.
func Starting(name, harness string) map[string][]byte {
	declared := "name: " + name + "\n"
	if harness != contract.Starter {
		declared += "harness: " + harness + "\n"
	}
	return map[string][]byte{
		contract.File: []byte(declared),
		Entry("neo"):  []byte("kind: agent\nsummary: A generalist agent of " + name + ".\n"),
		Prompt("neo"): []byte("# neo\n\nA generalist agent of " + name + ". Pragmatic, direct, explicit.\n"),
		".gitignore":  []byte(State + "/\n"),
	}
}
