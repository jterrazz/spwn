package schema

import (
	"fmt"
	"slices"
	"strings"

	"go.yaml.in/yaml/v3"
)

// value: a proof that a property changes a system: the document it runs with, the properties whose effect it claims,
// each as `<path> effect`, and its run on a fake system, which answers nil when the effect is seen.
type Proof struct {
	Does   string
	Proves []string
	Given  string
	Run    func(document []byte) error
}

// invariant: an effect proof bites: its run is green on its document, and red on the same document once a property it
// claims is taken out of every place the document writes it. A run that stays green without the property proves
// nothing, and every fault of the proof is answered at once.
func (p Proof) Bites() []string {
	if err := p.Run([]byte(p.Given)); err != nil {
		return []string{fmt.Sprintf("the proof %q is red on its own document: %v", p.Does, err)}
	}
	var faults []string
	for _, claimed := range p.Proves {
		path, obligation, _ := strings.Cut(claimed, " ")
		if obligation != OnASystem {
			faults = append(faults, fmt.Sprintf("the proof %q claims `%s`: a run on a system proves an `%s`, and a case proves the rest", p.Does, claimed, OnASystem))
			continue
		}
		taken, removed := without([]byte(p.Given), path)
		switch {
		case removed == 0:
			faults = append(faults, fmt.Sprintf("the proof %q claims `%s`, and its document does not write `%s`", p.Does, claimed, path))
		case p.Run(taken) == nil:
			faults = append(faults, fmt.Sprintf("the proof %q claims `%s`, and its run stays green without `%s`: claimed, not exercised", p.Does, claimed, path))
		}
	}
	return faults
}

// value: the document with a path of keys taken out of every place it is written, each list on the way opened, and
// how many places held it.
func without(document []byte, path string) ([]byte, int) {
	var root yaml.Node
	if yaml.Unmarshal(document, &root) != nil || len(root.Content) == 0 {
		return nil, 0
	}
	removed := 0
	var cut func(n *yaml.Node, keys []string)
	cut = func(n *yaml.Node, keys []string) {
		switch n.Kind {
		case yaml.SequenceNode:
			for _, item := range n.Content {
				cut(item, keys)
			}
		case yaml.MappingNode:
			for i := 0; i+1 < len(n.Content); i += 2 {
				switch {
				case n.Content[i].Value != keys[0]:
				case len(keys) == 1:
					n.Content = slices.Delete(n.Content, i, i+2)
					removed++
					return
				default:
					cut(n.Content[i+1], keys[1:])
				}
			}
		}
	}
	cut(root.Content[0], strings.Split(path, "."))
	taken, err := yaml.Marshal(root.Content[0])
	if err != nil {
		return nil, 0
	}
	return taken, removed
}
