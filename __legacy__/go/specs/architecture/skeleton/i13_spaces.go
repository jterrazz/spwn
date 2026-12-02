package skeleton

import (
	"fmt"
	"io/fs"
	"regexp"
	"slices"
	"strings"
)

var ruleI13 = Rule{ID: "I-13", Name: "the three spaces lean one way", Protects: "the product is three spaces, Machine, Agent and OS, each a zone of the core: Agent may lean on Machine and OS on both, never the reverse, and what they stand on imports none of them; the project, which the agents ask where they work, never asks for agents and never names how they are laid out: it is handed them at the composition", Check: Tree.spaces}

// invariant: the three spaces are zones of the core, one each, each in the folder of its name, and they lean one
// way: a space imports the spaces before it alone. What a space stands on, the kernel, an API or any zone a space
// imports that is none, imports no space.
func (t Tree) spaces() []string {
	var v []string
	held := map[string]string{}
	under := map[string]bool{kernel: true}
	for _, zonePath := range t.zonePaths() {
		zone := t.Zones[zonePath]
		under[zonePath] = under[zonePath] || zone.API
		if zone.Space == "" {
			continue
		}
		switch other, taken := held[zone.Space]; {
		case !slices.Contains(threeSpaces, zone.Space):
			v = append(v, fmt.Sprintf("%s/zone.yaml: space %q is not one of %v", zonePath, zone.Space, threeSpaces))
		case taken:
			v = append(v, fmt.Sprintf("%s/zone.yaml: the space %s is already %s", zonePath, zone.Space, other))
		case zonePath != "core/"+zone.Space:
			v = append(v, fmt.Sprintf("%s/zone.yaml: the space %s lives in core/%s", zonePath, zone.Space, zone.Space))
		}
		held[zone.Space] = zonePath
		for _, imported := range zone.Imports {
			below := t.Zones[imported].Space
			if below == "" {
				under[imported] = true
			} else if slices.Index(threeSpaces, below) >= slices.Index(threeSpaces, zone.Space) {
				v = append(v, fmt.Sprintf("%s/zone.yaml: imports %s: the spaces lean one way, %s, and the space %s never leans on the space %s", zonePath, imported, strings.Join(threeSpaces, " <- "), zone.Space, below))
			}
		}
	}
	for _, zonePath := range t.zonePaths() {
		zone := t.Zones[zonePath]
		for _, imported := range zone.Imports {
			if under[zonePath] && zone.Space == "" && t.Zones[imported].Space != "" {
				v = append(v, fmt.Sprintf("%s/zone.yaml: imports %s, a space: what a space stands on, the kernel, an API or a zone a space imports, imports no space", zonePath, imported))
			}
		}
	}
	for _, space := range threeSpaces {
		if held[space] == "" {
			v = append(v, fmt.Sprintf("product.yaml: the space %s is no zone: the core is the kernel, the two APIs and the three spaces, core/%s among them", space, space))
		}
	}
	return append(v, t.unasked()...)
}

// value: the brick of the OS space an agent asks where it works, and the space it never leans on in return.
const (
	askedProject = "core/os/project"
	agentSpace   = "core/agent"
)

// invariant: the project is asked by the agents and never asks back: it needs no brick of the Agent space and no
// file of it imports one, though its zone may, so an agent has one declaration, its own file, and one way to a
// project's agents, `agents.list`. No file of it names the agents' folder or an agent's prompt: the layout has one
// owner, the agent brick, and the project is handed what it renders, counts and makes.
func (t Tree) unasked() []string {
	var v []string
	for _, need := range t.Bricks[askedProject].Needs {
		if t.zoneOf(need) == agentSpace {
			v = append(v, fmt.Sprintf("%s: needs %s: the agents ask the project where they work, and the project never asks for agents", askedProject, need))
		}
	}
	for _, file := range t.files(askedProject, isGo) {
		for _, imported := range t.imports(file) {
			if inside, isLocal := local(imported); isLocal && t.zoneOf(inside) == agentSpace {
				v = append(v, fmt.Sprintf("%s: imports %s: the agents ask the project where they work, and the project never asks for agents", file, inside))
			}
		}
	}
	for _, file := range t.files(askedProject, func(string) bool { return true }) {
		raw, _ := fs.ReadFile(t.FS, file)
		if laid := agentsLayout.FindString(string(raw)); laid != "" {
			v = append(v, fmt.Sprintf("%s: names %s: how the agents are laid out in a project is the Agent space's alone, and the project is handed its agents at the composition", file, strings.TrimSpace(laid)))
		}
	}
	return v
}

// value: what names the agents' own layout in a project: their folder, `agents/` at a project's root or below a
// project's folder, or the word `"agents"` as a value, never a key, and the prompt's file. A run folder,
// `.spwn/agents/<name>`, is the project's own state, and a count of agents keyed `agents` is no layout.
var agentsLayout = regexp.MustCompile(`(?m)(?:^|[^/\w.-])agents/|(?:^|[^.\w-])[\w-]+/agents/|(?:^|[^:\w])"agents"(?:[^:]|$)|SOUL\.md`)
