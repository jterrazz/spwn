package schema

import (
	"fmt"
	"slices"
	"strings"

	"go.yaml.in/yaml/v3"
)

// invariant: a case proves the effect of a property only when its run on the fake systems bites: green on the case's
// document, red once the property is taken out of every place the document writes it, and red again once each word
// or yes-or-no it writes there is swapped for another. A run that stays green under one of them proves nothing. Every
// fault is answered at once.
func Bites(p Property, document []byte, run func(document []byte) error) []string {
	if err := run(document); err != nil {
		return []string{fmt.Sprintf("its run is red on its own document: %v", err)}
	}
	taken, removed := mutated(document, p.Path, nil)
	if removed == 0 {
		return []string{fmt.Sprintf("its document does not write `%s`", p.Path)}
	}
	var faults []string
	if run(taken) == nil {
		faults = append(faults, fmt.Sprintf("its run stays green without `%s`: claimed, not exercised", p.Path))
	}
	other, said := swap(p)
	if other == nil {
		return faults
	}
	if swapped, _ := mutated(document, p.Path, other); run(swapped) == nil {
		faults = append(faults, fmt.Sprintf("its run stays green with each value at `%s` swapped %s: claimed, not exercised", p.Path, said))
	}
	return faults
}

// value: what a written value of the property is swapped for, another word of its list or the other yes-or-no, and
// the words that say it; nil when the property holds neither.
func swap(p Property) (func(written string) string, string) {
	switch {
	case p.Type == "yes or no", p.Type == "list of yes or no":
		return func(written string) string { return map[string]string{"true": "false", "false": "true"}[written] }, "for the other of `true` and `false`"
	case len(p.Words) > 1:
		return func(written string) string { return p.Words[(slices.Index(p.Words, written)+1)%len(p.Words)] }, "for the next word of `" + strings.Join(p.Words, "`, `") + "`"
	}
	return nil, ""
}

// value: the document with a path of keys taken out of every place it is written, each list on the way opened, or,
// with a swap, every value written there swapped; and how many places held it.
func mutated(document []byte, path string, other func(string) string) ([]byte, int) {
	var root yaml.Node
	if yaml.Unmarshal(document, &root) != nil || len(root.Content) == 0 {
		return nil, 0
	}
	found := 0
	var swapped func(n *yaml.Node)
	swapped = func(n *yaml.Node) {
		if n.Kind == yaml.SequenceNode {
			for _, item := range n.Content {
				swapped(item)
			}
			return
		}
		n.Value = other(n.Value)
	}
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
				case len(keys) > 1:
					cut(n.Content[i+1], keys[1:])
				case other != nil:
					swapped(n.Content[i+1])
					found++
				default:
					n.Content = slices.Delete(n.Content, i, i+2)
					found++
					return
				}
			}
		}
	}
	cut(root.Content[0], strings.Split(path, "."))
	written, err := yaml.Marshal(root.Content[0])
	if err != nil {
		return nil, 0
	}
	return written, found
}
