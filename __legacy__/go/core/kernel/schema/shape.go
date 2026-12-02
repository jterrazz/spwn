package schema

import (
	"fmt"
	"slices"
	"strings"
)

// value: what a type reads, as data: everything derived from a document is derived from this, never from the code
// that reads it.
type Shape struct {
	// value: `text`, `yes-or-no`, `word`, `list` or `object`.
	Form   string
	Limits []Limit
	Words  []Meaning
	Of     *Shape
	// value: what an object is called in a sentence, with its article, and what it is.
	Noun   string
	Says   string
	Fields []Field
	Groups []Choice
	Rules  []Across
}

// value: one limit of a text or a list, by the rule that refuses what crosses it.
type Limit struct {
	Rule    string
	Says    string
	Pattern string
	Min     int
}

type Meaning struct {
	Value string
	Says  string
}

type Presence string

const (
	Always    Presence = "required"
	Sometimes Presence = "optional"
	Fallback  Presence = "defaulted"
	OneOf     Presence = "one of a group"
)

type Field struct {
	Key      string
	Shape    Shape
	Presence Presence
	Default  string
	Says     string
	Role     Role
	// value: the group the key is an arm of, of which a document writes exactly one.
	Group string
}

type Choice struct {
	ID   string
	Says string
	Arms []string
}

type Across struct {
	ID string
	At string
}

// value: one retired key: its path in the document, and the words that say what to write instead.
type Hint struct {
	Path string
	Says string
}

// value: one supported property of a document: its path of keys, what it holds, and every proof it owes. The list of
// them is exactly what is supported: the reading refuses the rest.
type Property struct {
	Document string
	// value: the path of keys, lists opened: `app.methods.cask`. Empty for the document itself.
	Path     string
	Type     string
	Presence Presence
	Words    []string
	Limits   []string
	Role     Role
	Says     string
	// value: the proofs owed, each by the name a case claims it with.
	Owes []string
}

func (s Shape) typed() string {
	switch s.Form {
	case "list":
		return "list of " + s.Of.typed()
	case "object":
		return s.Noun
	case "yes-or-no":
		return "yes or no"
	}
	return s.Form
}

// invariant: what a property owes is read from its shape alone: its presence, each word, each limit, each key
// group, each rule and each retired key of the object it holds, and a proof on a system when it changes one.
func owed(s Shape) (owes, words, limits []string) {
	inner := s
	if s.Form == "list" {
		owes = append(owes, "one")
		if !slices.ContainsFunc(s.Limits, func(limit Limit) bool { return limit.Rule == "too-few" }) {
			owes = append(owes, "empty")
		}
		for _, limit := range s.Limits {
			owes, limits = append(owes, limit.Rule), append(limits, limit.Says)
		}
		inner = *s.Of
	}
	for _, limit := range inner.Limits {
		owes, limits = append(owes, limit.Rule), append(limits, limit.Says)
	}
	for _, word := range inner.Words {
		owes, words = append(owes, "word."+word.Value), append(words, word.Value)
	}
	if len(inner.Words) > 0 {
		owes = append(owes, "no-word")
	}
	if inner.Form == "object" {
		owes = append(owes, "unknown-key")
		for _, group := range inner.Groups {
			owes = append(owes, "none."+group.ID, "two."+group.ID)
		}
		for _, rule := range inner.Rules {
			owes = append(owes, "rule."+rule.ID)
		}
	}
	return owes, words, limits
}

func properties(document string, root Shape, retired []Hint) []Property {
	owes, _, _ := owed(root)
	for _, hint := range retired {
		owes = append(owes, "retired."+hint.Path)
	}
	listed := []Property{{Document: document, Type: root.Noun, Presence: Always, Says: root.Says, Owes: append([]string{"no-kind", "other-kind"}, owes...)}}
	var walk func(s Shape, prefix string)
	walk = func(s Shape, prefix string) {
		for _, field := range s.Fields {
			p := Property{Document: document, Path: joined(prefix, field.Key), Type: field.Shape.typed(), Presence: field.Presence, Role: field.Role, Says: field.Says}
			p.Owes = []string{"accepted", "wrong-type"}
			switch field.Presence {
			case Always:
				p.Owes = append(p.Owes, "missing")
			case Fallback:
				p.Owes = append(p.Owes, "default")
			default:
				p.Owes = append(p.Owes, "absent")
			}
			owes, words, limits := owed(field.Shape)
			p.Owes, p.Words, p.Limits = append(p.Owes, owes...), words, limits
			if field.Role == Effect {
				p.Owes = append(p.Owes, "effect")
			}
			listed = append(listed, p)
			inner := field.Shape
			if inner.Form == "list" {
				inner = *inner.Of
			}
			walk(inner, p.Path)
		}
	}
	walk(root, "")
	return listed
}

// value: the one proof no document can give: that a property changes a system, which a run on a system proves.
const OnASystem = "effect"

// invariant: a case proves an obligation only when its document exercises it: a refusal owed is the refusal read, at
// that property; an acceptance owed is a document read whole, which writes the property, or leaves it out, as the
// obligation says. A claim the document does not exercise is refused in a sentence.
func Exercises(p Property, obligation string, root *Node, refusals Refusals) error {
	if !slices.Contains(p.Owes, obligation) {
		return fmt.Errorf("`%s` owes no `%s`", p.Path, obligation)
	}
	written := root.At(p.Path)
	whole := func(holds bool, what string) error {
		switch {
		case len(refusals) > 0:
			return fmt.Errorf("`%s` is proved by a document that is read whole, and this one is refused: %s", obligation, refusals[0].Says)
		case !holds:
			return fmt.Errorf("`%s` is proved by a document %s", obligation, what)
		}
		return nil
	}
	word, isWord := strings.CutPrefix(obligation, "word.")
	switch {
	case obligation == OnASystem:
		return fmt.Errorf("`%s` is proved on a system, never by a document alone", obligation)
	case obligation == "accepted":
		return whole(len(written) > 0, "that writes `"+p.Path+"`")
	case obligation == "absent", obligation == "default":
		return whole(len(written) == 0, "that leaves `"+p.Path+"` out")
	case obligation == "one", obligation == "empty":
		count := map[string]int{"one": 1, "empty": 0}[obligation]
		return whole(slices.ContainsFunc(written, func(n *Node) bool { return n.Form == Sequence && len(n.Items) == count }), fmt.Sprintf("whose `%s` holds %d", p.Path, count))
	case isWord:
		return whole(slices.ContainsFunc(written, func(n *Node) bool {
			return slices.ContainsFunc(n.opened(), func(item *Node) bool { return item.Text == word })
		}), "that writes `"+word+"` at `"+p.Path+"`")
	}
	if !slices.ContainsFunc(refusals, func(r Refusal) bool { return r.Rule == obligation && r.Property() == p.Path }) {
		return fmt.Errorf("`%s` is proved by a document refused under that rule at `%s`, and this one is not", obligation, p.Path)
	}
	return nil
}
