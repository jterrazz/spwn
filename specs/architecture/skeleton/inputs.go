package skeleton

import (
	"regexp"
	"strings"
)

// value: where an input is written on the command line, the kinds of value one takes, and what a name is.
var (
	inputName = regexp.MustCompile(`^[a-z][a-z0-9-]*$`)
)

// value: the nouns a name can be of: each one whose list a brick declares, or an extension gives or owes.
func (t Tree) listedNouns() map[string]bool {
	nouns := map[string]bool{}
	note := func(name string) {
		if noun, verb, _ := strings.Cut(name, "."); verb == "list" {
			nouns[noun] = true
		}
	}
	for name := range t.declaredCalls() {
		note(name)
	}
	for _, brickPath := range t.extensions() {
		for _, c := range t.Bricks[brickPath].Extension.Commands {
			note(c.Call)
		}
	}
	return nouns
}

// value: what a call takes, as the unit that owns it declares it.
func (t Tree) InputsOf(name string) []Input {
	owner := t.Bricks[t.OwnerOf(name)]
	if m := owner.Extension; m != nil {
		for _, c := range m.Commands {
			if c.Call == name {
				return c.Inputs
			}
		}
		return nil
	}
	return owner.Publishes.Inputs[name]
}

// value: the failures a call refuses with, by their codes, as the unit that owns it declares them.
func (t Tree) RefusesOf(name string) []string {
	owner := t.Bricks[t.OwnerOf(name)]
	if m := owner.Extension; m != nil {
		for _, c := range m.Commands {
			if c.Call == name {
				return c.refused()
			}
		}
		return nil
	}
	return owner.Publishes.Refuses[name]
}

// value: what a call takes as a person types it, each input between backquotes: an argument between angle brackets,
// an option with what it holds, one thing of its noun's list when it names one, and the letter it is also written by,
// what is not required between square brackets.
func usage(inputs []Input) string {
	said := make([]string, len(inputs))
	for i, in := range inputs {
		holds := in.Takes
		if in.Of != "" {
			holds = one(in.Of)
		}
		if len(in.Among) > 0 {
			holds = strings.Join(in.Among, ", ")
		}
		typed := "--" + in.Name
		switch in.As {
		case "argument":
			typed = "<" + in.Name + ">"
		case "option":
			typed += " <" + holds + ">"
		}
		if in.Many {
			typed += "..."
		}
		if !in.Required {
			typed = "[" + typed + "]"
		}
		said[i] = "`" + typed + "`"
		if in.Short != "" {
			said[i] += " or `-" + in.Short + "`"
		}
		if in.Owed {
			said[i] += " (owed)"
		}
	}
	return strings.Join(said, " ")
}

// value: one thing of a list, by the noun the list is named for: `machines` holds a `machine`, `sandboxes` a
// `sandbox`, `libraries` a `library`, and a noun with no plural is its own.
func one(noun string) string {
	switch {
	case strings.HasSuffix(noun, "ies"):
		return strings.TrimSuffix(noun, "ies") + "y"
	case strings.HasSuffix(noun, "xes"), strings.HasSuffix(noun, "sses"):
		return strings.TrimSuffix(noun, "es")
	default:
		return strings.TrimSuffix(noun, "s")
	}
}

// value: a folder of one of the roots the system gives a program for its configuration, its data, its state, its
// cache and its logs, on each system, with the name under it; what asks the system for one of those roots, or joins
// one by hand; a folder the system keeps for itself, which is read and is nobody's leaf; and the one brick whose code
// names the leaf.

var recordName = regexp.MustCompile(`^[a-z][a-z0-9-]*\.[a-z][a-z0-9-]*$`)
