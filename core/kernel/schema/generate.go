package schema

import (
	"encoding/json"
	"fmt"
	"math/rand/v2"
	"regexp"
	"regexp/syntax"
	"slices"
	"strings"
)

// invariant: a generated document is a tree the description allows, chosen by its seed alone: every required key,
// each optional key or not, one arm of each group, a word of each closed list, a text of each pattern. A rule across
// keys is not read here: whoever needs a document a rule accepts filters by the reading.
func Generate(d Described, seed uint64) *Node {
	g := &generator{random: rand.New(rand.NewPCG(seed, 0x5be7))}
	root := g.node(d.Describe(), 0)
	if root.Form == Mapping {
		root.Keys = append([]*Node{{Form: Text, Text: "kind"}}, root.Keys...)
		root.Items = append([]*Node{{Form: Text, Text: d.Named()}}, root.Items...)
	}
	return root
}

type generator struct {
	random *rand.Rand
}

func (g *generator) node(s Shape, variant int) *Node {
	switch s.Form {
	case "text":
		return &Node{Form: Text, Text: fitting(s.Limits, variant)}
	case "yes-or-no":
		return &Node{Form: YesNo, Text: []string{"true", "false"}[g.random.IntN(2)]}
	case "number":
		return &Node{Form: Number, Text: fmt.Sprint(variant + 1)}
	case "word":
		return &Node{Form: Text, Text: s.Words[variant%len(s.Words)].Value}
	case "list":
		return g.list(s)
	case "object":
		return g.object(s)
	}
	panic("schema: no document is generated of the form " + s.Form)
}

func (g *generator) list(s Shape) *Node {
	least, unique := 0, false
	for _, limit := range s.Limits {
		least = max(least, limit.Min)
		unique = unique || limit.Rule == "twice"
	}
	count := max(least, g.random.IntN(3))
	if unique && s.Of.Form == "word" {
		count = min(count, len(s.Of.Words))
	}
	n := &Node{Form: Sequence, Items: []*Node{}}
	start := g.random.IntN(8)
	for i := range count {
		n.Items = append(n.Items, g.node(*s.Of, start+i))
	}
	return n
}

func (g *generator) object(s Shape) *Node {
	n := &Node{Form: Mapping}
	chosen := map[string]string{}
	for _, group := range s.Groups {
		chosen[group.ID] = group.Arms[g.random.IntN(len(group.Arms))]
	}
	for _, field := range s.Fields {
		switch {
		case field.Group != "" && chosen[field.Group] != field.Key:
			continue
		case field.Presence != Always && field.Group == "" && g.random.IntN(4) == 0:
			continue
		}
		n.Keys = append(n.Keys, &Node{Form: Text, Text: field.Key})
		n.Items = append(n.Items, g.node(field.Shape, g.random.IntN(8)))
	}
	return n
}

// value: a text that every limit of a text allows: the shortest the pattern takes, made longer by the variant so
// that two variants are two texts.
func fitting(limits []Limit, variant int) string {
	for _, limit := range limits {
		if limit.Pattern == "" {
			continue
		}
		parsed, err := syntax.Parse(limit.Pattern, syntax.Perl)
		if err != nil {
			panic(fmt.Sprintf("schema: the pattern %s is no pattern: %v", limit.Pattern, err))
		}
		matcher := regexp.MustCompile(limit.Pattern)
		for v := variant; v < variant+16; v++ {
			var b strings.Builder
			spelled(&b, parsed.Simplify(), v)
			if written := b.String(); matcher.MatchString(written) && written != "" {
				return written
			}
		}
		panic("schema: no text of the pattern " + limit.Pattern + " is found")
	}
	return fmt.Sprintf("text%d", variant)
}

func spelled(b *strings.Builder, re *syntax.Regexp, variant int) {
	switch re.Op {
	case syntax.OpLiteral:
		b.WriteString(string(re.Rune))
	case syntax.OpCharClass:
		width := re.Rune[1] - re.Rune[0] + 1
		b.WriteRune(re.Rune[0] + rune(variant)%width)
	case syntax.OpAnyChar, syntax.OpAnyCharNotNL:
		b.WriteRune('a' + rune(variant%26))
	case syntax.OpCapture:
		spelled(b, re.Sub[0], variant)
	case syntax.OpStar, syntax.OpQuest:
		for range min(variant, 1+9*boolean(re.Op == syntax.OpStar)) {
			spelled(b, re.Sub[0], 0)
		}
	case syntax.OpPlus:
		for range 1 + variant {
			spelled(b, re.Sub[0], 0)
		}
	case syntax.OpRepeat:
		for range max(re.Min, 1) {
			spelled(b, re.Sub[0], variant)
		}
	case syntax.OpConcat:
		for _, sub := range re.Sub {
			spelled(b, sub, variant)
		}
	case syntax.OpAlternate:
		spelled(b, re.Sub[variant%len(re.Sub)], variant)
	}
}

func boolean(b bool) int {
	if b {
		return 1
	}
	return 0
}

var plain = regexp.MustCompile(`^[a-z][a-z0-9_-]*$`)

// invariant: a tree is printed one way: block keys in the order of the tree, four spaces a level, every text
// quoted, an empty list or map written flat; reading the print gives the same tree back.
func Print(n *Node) []byte {
	var b strings.Builder
	switch n.Form {
	case Mapping, Sequence:
		if len(n.Items) == 0 {
			b.WriteString(flat(n) + "\n")
		} else {
			block(&b, n, "")
		}
	default:
		b.WriteString(scalar(n) + "\n")
	}
	return []byte(b.String())
}

func block(b *strings.Builder, n *Node, indent string) {
	for i, item := range n.Items {
		lead := indent
		if n.Form == Sequence {
			lead = indent + "- "
		} else {
			lead = indent + keyed(n.Keys[i]) + ":"
		}
		switch {
		case n.Form == Sequence && item.Form == Mapping && len(item.Items) > 0:
			var inner strings.Builder
			block(&inner, item, indent+"  ")
			b.WriteString(lead + strings.TrimPrefix(inner.String(), indent+"  "))
		case (item.Form == Mapping || item.Form == Sequence) && len(item.Items) > 0:
			if n.Form == Sequence {
				b.WriteString(lead + flat(item) + "\n")
				continue
			}
			b.WriteString(lead + "\n")
			block(b, item, indent+"    ")
		case n.Form == Sequence:
			b.WriteString(lead + flat(item) + "\n")
		default:
			b.WriteString(lead + " " + flat(item) + "\n")
		}
	}
}

func flat(n *Node) string {
	switch n.Form {
	case Sequence:
		said := make([]string, len(n.Items))
		for i, item := range n.Items {
			said[i] = flat(item)
		}
		return "[" + strings.Join(said, ", ") + "]"
	case Mapping:
		said := make([]string, len(n.Items))
		for i, item := range n.Items {
			said[i] = keyed(n.Keys[i]) + ": " + flat(item)
		}
		return "{" + strings.Join(said, ", ") + "}"
	}
	return scalar(n)
}

func keyed(key *Node) string {
	if plain.MatchString(key.Text) && !slices.Contains([]string{"true", "false", "null", "yes", "no", "on", "off", "y", "n"}, key.Text) {
		return key.Text
	}
	return quoted(key.Text)
}

func scalar(n *Node) string {
	switch n.Form {
	case Nothing:
		return "null"
	case Text:
		return quoted(n.Text)
	}
	return n.Text
}

func quoted(text string) string {
	written, _ := json.Marshal(text)
	return string(written)
}

// invariant: what comes free from a description holds on every seed: each generated document is read whole, or is
// refused by a rule across keys alone; its print read back prints the same; each mutation of it is refused at its
// property under its obligation; and over the seeds every obligation a document can prove is reached, but a proof
// on a system, a rule across keys and a retired key, which a person writes. It answers what does not hold.
func Generated(d Described, seeds int) []string {
	var faults []string
	reached := map[string]bool{}
	accepted := 0
	for seed := range seeds {
		printed := Print(Generate(d, uint64(seed)))
		root, refusals := d.Judge("generated.yaml", printed)
		if slices.ContainsFunc(refusals, func(r Refusal) bool { return !strings.HasPrefix(r.Rule, "rule.") }) {
			faults = append(faults, fmt.Sprintf("seed %d: a generated document is refused:\n%s\n%s", seed, refusals.Error(), printed))
			continue
		}
		if len(refusals) > 0 {
			continue
		}
		accepted++
		if again := Print(root); string(again) != string(printed) {
			faults = append(faults, fmt.Sprintf("seed %d: the print read back prints otherwise:\n%s\n%s", seed, printed, again))
		}
		for _, p := range d.Properties() {
			for _, obligation := range p.Owes {
				if Exercises(p, obligation, root, nil) == nil {
					reached[p.Path+" "+obligation] = true
				}
			}
		}
		for _, m := range Mutations(d, root) {
			mutated := Print(m.Document)
			if _, refused := d.Judge("mutated.yaml", mutated); slices.ContainsFunc(refused, func(r Refusal) bool { return r.Rule == m.Obligation && r.Property() == m.Property }) {
				reached[m.Property+" "+m.Obligation] = true
			} else {
				faults = append(faults, fmt.Sprintf("seed %d: `%s` owes `%s`, and its mutation is not refused so:\n%s\n%s", seed, m.Property, m.Obligation, refused.Error(), mutated))
			}
		}
	}
	if accepted == 0 {
		return append(faults, fmt.Sprintf("none of %d generated documents is read whole", seeds))
	}
	for _, p := range d.Properties() {
		for _, obligation := range p.Owes {
			if obligation == OnASystem || strings.HasPrefix(obligation, "rule.") || strings.HasPrefix(obligation, "retired.") || reached[p.Path+" "+obligation] {
				continue
			}
			faults = append(faults, fmt.Sprintf("`%s` owes `%s`, and no generated document reaches it in %d seeds", p.Path, obligation, seeds))
		}
	}
	return faults
}

// value: one document refused under one obligation: the generated document with one thing wrong, and the property
// and the rule its refusal must name.
type Mutation struct {
	Property   string
	Obligation string
	Document   *Node
}

// invariant: each refusal a property owes is reached from a document the description allows by one change, made at
// the property: a key taken out, a value of another form, a key no document has, a word of no list, a text the
// pattern refuses or that is empty, a list too short or holding one text twice, a group left with none of its keys
// or given two. A rule across keys and a retired key are written by a person, never mutated.
func Mutations(d Described, valid *Node) []Mutation {
	var made []Mutation
	root := d.Describe()
	for _, p := range d.Properties() {
		at := shapeAt(root, p.Path)
		for _, obligation := range p.Owes {
			changed := clone(valid)
			if broken(changed, at, p.Path, obligation) {
				made = append(made, Mutation{Property: p.Path, Obligation: obligation, Document: changed})
			}
		}
	}
	return made
}

func shapeAt(root Shape, path string) *Shape {
	at := &root
	if path == "" {
		return at
	}
	for _, key := range strings.Split(path, ".") {
		if at.Form == "list" {
			at = at.Of
		}
		found := slices.IndexFunc(at.Fields, func(f Field) bool { return f.Key == key })
		if found < 0 {
			return nil
		}
		at = &at.Fields[found].Shape
	}
	return at
}

func broken(root *Node, at *Shape, path, obligation string) bool {
	targets := root.At(path)
	if at == nil || len(targets) == 0 {
		return false
	}
	target := targets[0]
	inner := target
	if target.Form == Sequence && at.Form == "list" {
		if len(target.Items) == 0 {
			inner = nil
		} else {
			inner = target.Items[0]
		}
	}
	set := func(n *Node, to Node) bool {
		if n == nil {
			return false
		}
		*n = to
		return true
	}
	object := target
	if at.Form == "list" && at.Of.Form == "object" {
		object, at = inner, at.Of
	}
	group, grouped := strings.CutPrefix(obligation, "none.")
	two, paired := strings.CutPrefix(obligation, "two.")
	switch {
	case obligation == "no-kind":
		return taken(root, "kind")
	case obligation == "other-kind":
		_, kind := root.Key("kind")
		return set(kind, Node{Form: Text, Text: "other"})
	case obligation == "missing":
		parent, key := path[:max(strings.LastIndex(path, "."), 0)], path[strings.LastIndex(path, ".")+1:]
		for _, holder := range root.At(parent) {
			for _, opened := range holder.opened() {
				if taken(opened, key) {
					return true
				}
			}
		}
		return false
	case obligation == "wrong-type":
		if target.Form == Sequence || target.Form == Mapping {
			return set(target, Node{Form: Text, Text: "x"})
		}
		return set(target, Node{Form: Sequence, Items: []*Node{}})
	case obligation == "unknown-key":
		if object == nil || object.Form != Mapping {
			return false
		}
		object.Keys, object.Items = append(object.Keys, &Node{Form: Text, Text: "unknowable"}), append(object.Items, &Node{Form: Text, Text: "x"})
		return true
	case obligation == "no-word":
		return set(inner, Node{Form: Text, Text: "zz-no-word"})
	case obligation == "empty-text":
		return set(inner, Node{Form: Text, Text: ""})
	case obligation == "does-not-fit":
		for _, limit := range append(slices.Clone(at.Limits), limitsOf(at.Of)...) {
			if limit.Pattern == "" {
				continue
			}
			for _, text := range []string{"!", "A B", "0", "-", "a b c", "é"} {
				if !regexp.MustCompile(limit.Pattern).MatchString(text) {
					return set(inner, Node{Form: Text, Text: text})
				}
			}
		}
		return false
	case obligation == "too-few":
		if target.Form != Sequence {
			return false
		}
		target.Items = target.Items[:0]
		return true
	case obligation == "twice":
		if inner == nil || inner.Form != Text {
			return false
		}
		target.Items = append(target.Items, &Node{Form: Text, Text: inner.Text})
		return true
	case grouped:
		if object == nil || object.Form != Mapping {
			return false
		}
		for _, arm := range armsOf(*at, group) {
			taken(object, arm)
		}
		return true
	case paired:
		if object == nil || object.Form != Mapping {
			return false
		}
		for _, arm := range armsOf(*at, two) {
			if key, _ := object.Key(arm); key == nil {
				field, _ := fieldOf(at.Fields, arm)
				g := &generator{random: rand.New(rand.NewPCG(2, 2))}
				object.Keys, object.Items = append(object.Keys, &Node{Form: Text, Text: arm}), append(object.Items, g.node(field.Shape, 0))
				return true
			}
		}
	}
	return false
}

func limitsOf(s *Shape) []Limit {
	if s == nil {
		return nil
	}
	return s.Limits
}

func armsOf(s Shape, id string) []string {
	at := slices.IndexFunc(s.Groups, func(c Choice) bool { return c.ID == id })
	if at < 0 {
		return nil
	}
	return s.Groups[at].Arms
}

func taken(n *Node, key string) bool {
	if n == nil || n.Form != Mapping {
		return false
	}
	for i, k := range n.Keys {
		if k.Text == key {
			n.Keys, n.Items = slices.Delete(n.Keys, i, i+1), slices.Delete(n.Items, i, i+1)
			return true
		}
	}
	return false
}

func clone(n *Node) *Node {
	if n == nil {
		return nil
	}
	c := *n
	c.Keys, c.Items = nil, nil
	for _, key := range n.Keys {
		c.Keys = append(c.Keys, clone(key))
	}
	for _, item := range n.Items {
		c.Items = append(c.Items, clone(item))
	}
	if n.Form == Sequence && c.Items == nil {
		c.Items = []*Node{}
	}
	return &c
}
