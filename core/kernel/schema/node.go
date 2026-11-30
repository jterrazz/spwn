package schema

import (
	"bytes"
	"errors"
	"fmt"
	"io"
	"regexp"
	"slices"
	"strconv"
	"strings"

	"go.yaml.in/yaml/v3"
)

// value: what a place of a document holds, as a person would say it.
type Form int

const (
	Nothing Form = iota
	Text
	Number
	YesNo
	Sequence
	Mapping
)

// value: one place of a document, with where it is written: a scalar and its text, a list and its items, or keys and
// their values, in the order of the file.
type Node struct {
	Form   Form
	Line   int
	Column int
	Text   string
	Keys   []*Node
	Items  []*Node
}

func (n *Node) is() string {
	return [...]string{"nothing", "text", "a number", "a yes or no", "a list", "a map of keys"}[n.Form]
}

// value: a key of a map and what it holds; both nil when the map does not write the key.
func (n *Node) Key(name string) (key, held *Node) {
	if n == nil || n.Form != Mapping {
		return nil, nil
	}
	for i, key := range n.Keys {
		if key.Text == name {
			return key, n.Items[i]
		}
	}
	return nil, nil
}

// value: every place a path of keys reaches, each list on the way opened: `app.methods.cask` is the cask of every
// method. The empty path is the document itself.
func (n *Node) At(path string) []*Node {
	reached := []*Node{n}
	if n == nil {
		return nil
	}
	if path == "" {
		return reached
	}
	for _, name := range strings.Split(path, ".") {
		var next []*Node
		for _, node := range reached {
			for _, opened := range node.opened() {
				if _, held := opened.Key(name); held != nil {
					next = append(next, held)
				}
			}
		}
		reached = next
	}
	return reached
}

func (n *Node) opened() []*Node {
	if n.Form == Sequence {
		return n.Items
	}
	return []*Node{n}
}

// value: one thing wrong in a document: where, under which rule, and the sentence a person reads, with the nearest
// name the document could have meant and the page that lists every key.
type Refusal struct {
	File   string
	Line   int
	Column int
	// value: the path of keys to what is refused, an item of a list by its index: `app.methods[0].cask`.
	Path string
	// value: the rule that refused, by the name of the proof it owes: `missing`, `unknown-key`, `rule.<id>`.
	Rule    string
	Says    string
	Nearest string
	See     string
}

func (r Refusal) Error() string {
	return fmt.Sprintf("%s:%d:%d: %s", r.File, r.Line, r.Column, r.Says)
}

// value: the path of a refusal as the property it belongs to: the indexes of the lists dropped.
func (r Refusal) Property() string {
	return indexed.ReplaceAllString(r.Path, "")
}

var indexed = regexp.MustCompile(`\[\d+\]`)

// value: everything wrong in one document, in the order of the file.
// invariant: a reading answers every refusal of a file at once, never the first alone.
type Refusals []Refusal

func (r Refusals) Error() string {
	said := make([]string, 0, len(r)+1)
	for _, refusal := range r {
		said = append(said, refusal.Error())
	}
	if len(r) > 0 && r[0].See != "" {
		said = append(said, "every key it reads: "+r[0].See)
	}
	return strings.Join(said, "\n")
}

// value: the sentences alone, each with its line and its column, as a golden pins them.
func (r Refusals) Sentences() []string {
	said := make([]string, len(r))
	for i, refusal := range r {
		said[i] = fmt.Sprintf("%d:%d: %s", refusal.Line, refusal.Column, refusal.Says)
	}
	return said
}

func (r Refusals) sorted() Refusals {
	slices.SortStableFunc(r, func(a, b Refusal) int {
		if a.Line != b.Line {
			return a.Line - b.Line
		}
		return a.Column - b.Column
	})
	return r
}

// value: what one refusal is about, as a document that keeps its own words for it reads it: the rule, the path, the
// text written there, and for a key group or a closed list what was written and what could be.
type Fault struct {
	Rule string
	Path string
	Text string
	Has  []string
	Arms []string
	// value: every word of the closed list a `no-word` refusal names.
	Words []string
}

// value: the property the fault is at, the indexes of the lists dropped.
func (f Fault) Property() string {
	return indexed.ReplaceAllString(f.Path, "")
}

// value: the place, counted from 1, of the last list item on the path; 0 when the path opens no list.
func (f Fault) Item() int {
	found := indexed.FindAllString(f.Path, -1)
	if len(found) == 0 {
		return 0
	}
	at, _ := strconv.Atoi(strings.Trim(found[len(found)-1], "[]"))
	return at + 1
}

type reading struct {
	file     string
	see      string
	head     string
	retired  []Hint
	words    func(Fault) string
	refusals Refusals
}

func (r *reading) refuse(at *Node, path, rule, says, nearest string) {
	r.refused(at, Fault{Rule: rule, Path: path}, says, nearest)
}

// invariant: a document that keeps its own words for a refusal is asked first; its sentence replaces the reading's,
// and the nearest name is still said after it.
func (r *reading) refused(at *Node, fault Fault, says, nearest string) {
	path, rule := fault.Path, fault.Rule
	if at != nil {
		fault.Text = at.Text
	}
	if r.words != nil {
		if own := r.words(fault); own != "" {
			says = own
		}
	}
	if nearest != "" {
		says += "; the nearest is `" + nearest + "`"
	}
	refusal := Refusal{File: r.file, Line: 1, Column: 1, Path: path, Rule: rule, Says: says, Nearest: nearest, See: r.see}
	if at != nil {
		refusal.Line, refusal.Column = at.Line, at.Column
	}
	r.refusals = append(r.refusals, refusal)
}

var located = regexp.MustCompile(`^yaml: line (\d+): (.*)$`)

// invariant: a document is read strictly: one document a file, no anchor, no alias, no merge key, no key written
// twice, every key a plain word. What is refused here is refused before any schema reads the tree.
func tree(raw []byte, r *reading) *Node {
	decoder := yaml.NewDecoder(bytes.NewReader(raw))
	var document yaml.Node
	if err := decoder.Decode(&document); errors.Is(err, io.EOF) {
		r.refuse(nil, "", "unreadable", "it is empty", "")
		return nil
	} else if err != nil {
		at, says := &Node{Line: 1, Column: 1}, strings.TrimPrefix(err.Error(), "yaml: ")
		if found := located.FindStringSubmatch(err.Error()); found != nil {
			at.Line, _ = strconv.Atoi(found[1])
			says = found[2]
		}
		r.refuse(at, "", "unreadable", "it is not YAML: "+says, "")
		return nil
	}
	var second yaml.Node
	if err := decoder.Decode(&second); !errors.Is(err, io.EOF) {
		r.refuse(&Node{Line: max(second.Line, 1), Column: max(second.Column, 1)}, "", "strict", "it holds a second document: a file is one document", "")
	}
	if len(document.Content) == 0 {
		r.refuse(nil, "", "unreadable", "it is empty", "")
		return nil
	}
	return grown(document.Content[0], "", r)
}

func grown(y *yaml.Node, path string, r *reading) *Node {
	n := &Node{Line: y.Line, Column: y.Column}
	if y.Anchor != "" && y.Kind != yaml.AliasNode {
		r.refuse(n, path, "strict", "an anchor (`&"+y.Anchor+"`) is not read: write the value where it is used", "")
	}
	switch y.Kind {
	case yaml.AliasNode:
		r.refuse(n, path, "strict", "an alias (`*"+y.Value+"`) is not read: write the value where it is used", "")
	case yaml.SequenceNode:
		n.Form = Sequence
		for i, item := range y.Content {
			n.Items = append(n.Items, grown(item, fmt.Sprintf("%s[%d]", path, i), r))
		}
	case yaml.MappingNode:
		n.Form = Mapping
		for i := 0; i+1 < len(y.Content); i += 2 {
			key, held := y.Content[i], y.Content[i+1]
			at := &Node{Form: Text, Line: key.Line, Column: key.Column, Text: key.Value}
			switch {
			case key.Kind != yaml.ScalarNode:
				r.refuse(at, path, "strict", "a key is a plain word, never a list or a map", "")
				continue
			case key.ShortTag() == "!!merge":
				r.refuse(at, path, "strict", "a merge key (`<<`) is not read: write the keys where they are used", "")
				continue
			}
			if written, _ := n.Key(key.Value); written != nil {
				r.refuse(at, joined(path, key.Value), "strict", fmt.Sprintf("`%s` is written twice, the first time at line %d", joined(path, key.Value), written.Line), "")
				continue
			}
			n.Keys = append(n.Keys, at)
			n.Items = append(n.Items, grown(held, joined(path, key.Value), r))
		}
	case yaml.ScalarNode:
		n.Text = y.Value
		switch y.ShortTag() {
		case "!!null":
			n.Form = Nothing
		case "!!int", "!!float":
			n.Form = Number
		case "!!bool":
			n.Form = YesNo
		default:
			n.Form = Text
		}
	}
	return n
}

func joined(path, key string) string {
	if path == "" {
		return key
	}
	return path + "." + key
}

func subject(path string) string {
	if path == "" {
		return "it"
	}
	return "`" + path + "`"
}

func wrong(path string, n *Node, wanted string) string {
	return subject(path) + " is " + n.is() + ", where " + wanted + " is expected"
}

// value: the name of a list the one written could have meant: the closest by edits, when it is close enough to be a
// slip of the hand.
func nearest(written string, known []string) string {
	best, least := "", max(2, len(written)/3)+1
	for _, name := range known {
		if d := distance(written, name); d < least {
			best, least = name, d
		}
	}
	return best
}

func distance(a, b string) int {
	row := make([]int, len(b)+1)
	for j := range row {
		row[j] = j
	}
	for i := 1; i <= len(a); i++ {
		previous := row[0]
		row[0] = i
		for j := 1; j <= len(b); j++ {
			cost := 1
			if a[i-1] == b[j-1] {
				cost = 0
			}
			previous, row[j] = row[j], min(row[j]+1, row[j-1]+1, previous+cost)
		}
	}
	return row[len(b)]
}
