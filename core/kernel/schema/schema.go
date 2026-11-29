package schema

import (
	"fmt"
	"reflect"
	"regexp"
	"slices"
	"strings"
)

// value: what reads one value of T from a document and describes itself as data. The set is closed: this brick
// alone gives one, so every shape a document can take is a shape every derivation knows.
type Type[T any] interface {
	Shape() Shape
	read(n *Node, path string, r *reading) T
}

// value: what a property is for, which decides the proofs it owes.
type Role int

const (
	// value: words a person reads: a name, a summary.
	Label Role = iota
	// value: the name of another document.
	Link
	// value: what changes a system once applied, and so owes a proof on a system.
	Effect
)

func (r Role) String() string {
	return [...]string{"label", "link", "effect"}[r]
}

type text struct {
	limits  []Limit
	pattern *regexp.Regexp
	fits    string
	filled  bool
}

type StringRule func(*text)

// value: the form a text takes, with the words that say it: `lowercase letters, digits and dashes`.
func Pattern(expression, says string) StringRule {
	return func(t *text) {
		t.pattern, t.fits = regexp.MustCompile(expression), says
		t.limits = append(t.limits, Limit{Rule: "does-not-fit", Says: says, Pattern: expression})
	}
}

func NonEmpty() StringRule {
	return func(t *text) {
		t.filled = true
		t.limits = append(t.limits, Limit{Rule: "empty-text", Says: "never empty", Min: 1})
	}
}

func String(rules ...StringRule) Type[string] {
	t := &text{}
	for _, rule := range rules {
		rule(t)
	}
	return t
}

func (t *text) Shape() Shape { return Shape{Form: "text", Limits: t.limits} }

func (t *text) read(n *Node, path string, r *reading) string {
	switch {
	case n.Form != Text:
		r.refuse(n, path, "wrong-type", wrong(path, n, "text"), "")
		return ""
	case t.filled && n.Text == "":
		r.refuse(n, path, "empty-text", subject(path)+" is empty", "")
	case t.pattern != nil && !t.pattern.MatchString(n.Text):
		r.refuse(n, path, "does-not-fit", subject(path)+" is not "+t.fits, "")
	}
	return n.Text
}

type yesNo struct{}

func Bool() Type[bool] { return yesNo{} }

func (yesNo) Shape() Shape { return Shape{Form: "yes-or-no"} }

func (yesNo) read(n *Node, path string, r *reading) bool {
	if n.Form != YesNo {
		r.refuse(n, path, "wrong-type", wrong(path, n, "`true` or `false`"), "")
		return false
	}
	return n.Text == "true"
}

// value: one word of a closed list, and what it means, for the page and for whoever completes a document.
type Word[E ~string] struct {
	Value E
	Says  string
}

type enum[E ~string] struct {
	words []Word[E]
}

func Enum[E ~string](words ...Word[E]) Type[E] { return enum[E]{words} }

func (e enum[E]) Shape() Shape {
	shape := Shape{Form: "word"}
	for _, word := range e.words {
		shape.Words = append(shape.Words, Meaning{Value: string(word.Value), Says: word.Says})
	}
	return shape
}

func (e enum[E]) read(n *Node, path string, r *reading) E {
	if n.Form != Text {
		r.refuse(n, path, "wrong-type", wrong(path, n, "a word"), "")
		return ""
	}
	known := make([]string, len(e.words))
	for i, word := range e.words {
		known[i] = string(word.Value)
		if known[i] == n.Text {
			return word.Value
		}
	}
	r.refused(n, Fault{Rule: "no-word", Path: path, Words: known}, fmt.Sprintf("%s is `%s`, and it is one of `%s`", subject(path), n.Text, strings.Join(known, "`, `")), nearest(n.Text, known))
	return ""
}

type list[T any] struct {
	of     Type[T]
	limits []Limit
}

type ListRule func() Limit

func AtLeast(count int) ListRule {
	return func() Limit { return Limit{Rule: "too-few", Says: fmt.Sprintf("at least %d", count), Min: count} }
}

// invariant: a list of words holds each word once.
func Unique() ListRule {
	return func() Limit { return Limit{Rule: "twice", Says: "each once"} }
}

func List[T any](of Type[T], rules ...ListRule) Type[[]T] {
	l := list[T]{of: of}
	for _, rule := range rules {
		l.limits = append(l.limits, rule())
	}
	return l
}

func (l list[T]) Shape() Shape {
	of := l.of.Shape()
	return Shape{Form: "list", Of: &of, Limits: l.limits}
}

func (l list[T]) read(n *Node, path string, r *reading) []T {
	if n.Form != Sequence {
		r.refuse(n, path, "wrong-type", wrong(path, n, "a list"), "")
		return nil
	}
	read := make([]T, len(n.Items))
	for i, item := range n.Items {
		read[i] = l.of.read(item, fmt.Sprintf("%s[%d]", path, i), r)
	}
	for _, limit := range l.limits {
		switch {
		case limit.Rule == "too-few" && len(n.Items) < limit.Min:
			r.refuse(n, path, "too-few", fmt.Sprintf("%s holds %d, and it holds %s", subject(path), len(n.Items), limit.Says), "")
		case limit.Rule == "twice":
			seen := map[string]bool{}
			for _, item := range n.Items {
				if item.Form == Text && seen[item.Text] {
					r.refuse(item, path, "twice", fmt.Sprintf("%s holds `%s` twice", subject(path), item.Text), "")
				}
				seen[item.Text] = true
			}
		}
	}
	return read
}

type maybe[T any] struct{ of Type[T] }

// value: a value that may be absent: nil when its key is not written, read when it is.
func Maybe[T any](of Type[T]) Type[*T] { return maybe[T]{of} }

func (m maybe[T]) Shape() Shape { return m.of.Shape() }

func (m maybe[T]) read(n *Node, path string, r *reading) *T {
	read := m.of.read(n, path, r)
	return &read
}

// value: the keys of an object while it is bound: once to describe it, then once per document to read it.
type Fields struct {
	shape  *Shape
	bound  map[uintptr]string
	node   *Node
	path   string
	r      *reading
	known  []string
	groups []*Group
}

type binding struct {
	key      string
	shape    Shape
	presence Presence
	fallback string
	says     string
	role     Role
	group    *Group
	into     any
	read     func(n *Node, path string)
	absent   func()
}

func (f *Fields) bind(b binding) {
	if f.shape != nil {
		address := reflect.ValueOf(b.into).Pointer()
		if other, taken := f.bound[address]; taken {
			panic(fmt.Sprintf("schema: %s: the keys `%s` and `%s` bind one field: a key has no second name", f.shape.Noun, other, b.key))
		}
		f.bound[address] = b.key
		field := Field{Key: b.key, Shape: b.shape, Presence: b.presence, Default: b.fallback, Says: b.says, Role: b.role}
		if b.group != nil {
			field.Group = b.group.id
		}
		f.shape.Fields = append(f.shape.Fields, field)
		return
	}
	f.known = append(f.known, b.key)
	_, held := f.node.Key(b.key)
	switch {
	case held != nil:
		if b.group != nil {
			b.group.has = append(b.group.has, b.key)
		}
		b.read(held, joined(f.path, b.key))
	case b.presence == Always:
		f.r.refuse(f.node, joined(f.path, b.key), "missing", fmt.Sprintf("%s has no `%s`", subject(f.path), b.key), "")
	case b.absent != nil:
		b.absent()
	}
}

func Required[V any](f *Fields, key string, into *V, of Type[V], says string, role Role) {
	f.bind(binding{key: key, shape: of.Shape(), presence: Always, says: says, role: role, into: into, read: func(n *Node, path string) { *into = of.read(n, path, f.r) }})
}

// invariant: an absent optional key leaves the zero value.
func Optional[V any](f *Fields, key string, into *V, of Type[V], says string, role Role) {
	f.bind(binding{key: key, shape: of.Shape(), presence: Sometimes, says: says, role: role, into: into, read: func(n *Node, path string) { *into = of.read(n, path, f.r) }})
}

func Defaulted[V any](f *Fields, key string, into *V, of Type[V], otherwise V, says string, role Role) {
	f.bind(binding{key: key, shape: of.Shape(), presence: Fallback, fallback: fmt.Sprint(otherwise), says: says, role: role, into: into,
		read: func(n *Node, path string) { *into = of.read(n, path, f.r) }, absent: func() { *into = otherwise }})
}

// value: keys of which a document writes exactly one: a union said by its keys.
type Group struct {
	id   string
	says string
	arms []string
	has  []string
}

func ExactlyOne(f *Fields, id, says string) *Group {
	g := &Group{id: id, says: says}
	if f.shape != nil {
		f.shape.Groups = append(f.shape.Groups, Choice{ID: id, Says: says})
	}
	f.groups = append(f.groups, g)
	return g
}

func Arm[V any](f *Fields, g *Group, key string, into *V, of Type[V], says string, role Role) {
	g.arms = append(g.arms, key)
	if f.shape != nil {
		for i := range f.shape.Groups {
			if f.shape.Groups[i].ID == g.id {
				f.shape.Groups[i].Arms = append(f.shape.Groups[i].Arms, key)
			}
		}
	}
	f.bind(binding{key: key, shape: of.Shape(), presence: OneOf, says: says, role: role, group: g, into: into, read: func(n *Node, path string) { *into = of.read(n, path, f.r) }})
}

// value: a key a document no longer has, by its path, kept as the words of its refusal and as nothing else: a
// kindness to whoever still writes it.
// invariant: a retired key is bound to no field and its value is never read: a hint takes no field and no type, a
// document that binds a key it also retires panics, and a file that writes one is refused whatever it holds under
// it. The hints of a document are one list, in one file beside its description, never a line of the description.
func Retired(path, sentence string) Hint {
	return Hint{Path: path, Says: sentence}
}

// value: a rule across the keys of one object: its name, the key its refusal points at, and the check, which answers
// the sentence of the refusal or nothing.
type Check[T any] struct {
	id    string
	at    string
	check func(T) string
}

func Rule[T any](id, at string, check func(T) string) Check[T] {
	return Check[T]{id: id, at: at, check: check}
}

type object[T any] struct {
	bind   func(*T, *Fields)
	checks []Check[T]
	shape  Shape
}

// invariant: an object is a struct bound key by key: every exported field is bound by exactly one key, or describing
// it panics, so the struct and the document cannot disagree and a key has no second name.
func Object[T any](noun, says string, bind func(*T, *Fields), checks ...Check[T]) Type[T] {
	o := &object[T]{bind: bind, checks: checks, shape: Shape{Form: "object", Noun: noun, Says: says}}
	var described T
	f := &Fields{shape: &o.shape, bound: map[uintptr]string{}}
	bind(&described, f)
	fields := reflect.ValueOf(&described).Elem()
	for i := 0; fields.Kind() == reflect.Struct && i < fields.NumField(); i++ {
		if field := fields.Type().Field(i); field.IsExported() {
			if _, bound := f.bound[fields.Field(i).Addr().Pointer()]; !bound {
				panic(fmt.Sprintf("schema: %s: the field %s is bound by no key", noun, field.Name))
			}
		}
	}
	for _, check := range checks {
		o.shape.Rules = append(o.shape.Rules, Across{ID: check.id, At: check.at})
	}
	return o
}

func (o *object[T]) Shape() Shape { return o.shape }

func (o *object[T]) read(n *Node, path string, r *reading) T {
	var read T
	if n.Form != Mapping {
		r.refuse(n, path, "wrong-type", wrong(path, n, "a map of keys"), "")
		return read
	}
	before := len(r.refusals)
	f := &Fields{node: n, path: path, r: r}
	if path == "" && r.head != "" {
		f.known = append(f.known, r.head)
	}
	o.bind(&read, f)
	for _, group := range f.groups {
		switch len(group.has) {
		case 1:
		case 0:
			r.refused(n, Fault{Rule: "none." + group.id, Path: path, Arms: group.arms}, subject(path)+" "+group.says+", and it has none", "")
		default:
			at, _ := n.Key(group.has[1])
			r.refused(at, Fault{Rule: "two." + group.id, Path: path, Has: group.has, Arms: group.arms}, subject(path)+" "+group.says+", and it has `"+strings.Join(group.has, "` and `")+"`", "")
		}
	}
	for _, key := range n.Keys {
		if slices.Contains(f.known, key.Text) {
			continue
		}
		gone := indexed.ReplaceAllString(joined(path, key.Text), "")
		if at := slices.IndexFunc(r.retired, func(hint Hint) bool { return hint.Path == gone }); at >= 0 {
			r.refuse(key, "", "retired."+gone, fmt.Sprintf("`%s` is no key of %s now: %s", joined(path, key.Text), o.shape.Noun, r.retired[at].Says), "")
			continue
		}
		r.refuse(key, path, "unknown-key", fmt.Sprintf("`%s` is no key of %s", joined(path, key.Text), o.shape.Noun), nearest(key.Text, f.known))
	}
	if len(r.refusals) > before {
		return read
	}
	for _, check := range o.checks {
		if says := check.check(read); says != "" {
			at, _ := n.Key(check.at)
			if at == nil {
				at = n
			}
			r.refuse(at, path, "rule."+check.id, says, "")
		}
	}
	return read
}

// value: one kind of document: the word its file opens with, the page that lists its keys, and its root.
// invariant: a file says its kind and no number: one shape per kind is read, and a file that does not fit is told
// what to change, never rewritten.
type Document[T any] struct {
	Kind    string
	Address string
	Root    Type[T]
	// value: the keys it no longer has, each with the words it is refused with.
	Retired []Hint
	// value: the document's own sentence for a refusal it keeps words for, or nothing, for the reading's own.
	Sentences func(Fault) string
}

// invariant: a key is described or retired, never both.
func (d Document[T]) whole() []Property {
	listed := properties(d.Kind, d.Root.Shape(), d.Retired)
	for _, hint := range d.Retired {
		if slices.ContainsFunc(listed, func(p Property) bool { return p.Path == hint.Path }) {
			panic(fmt.Sprintf("schema: %s: the key `%s` is retired and bound: a retired key is the words of a refusal alone", d.Kind, hint.Path))
		}
	}
	return listed
}

// value: a document as the tools that derive from it see it, whatever value it reads.
type Described interface {
	Named() string
	Page() string
	Describe() Shape
	Properties() []Property
	Gone() []Hint
	Judge(file string, raw []byte) (*Node, Refusals)
}

func (d Document[T]) Named() string   { return d.Kind }
func (d Document[T]) Page() string    { return d.Address }
func (d Document[T]) Describe() Shape { return d.Root.Shape() }

// invariant: the kind is judged first, then every key; a reading answers the value, the tree it was read from, and
// every refusal of the file at once, in the order of the file.
func (d Document[T]) Parse(file string, raw []byte) (T, *Node, Refusals) {
	var read T
	d.whole()
	r := &reading{file: file, see: d.Address, head: "kind", retired: d.Retired, words: d.Sentences}
	root := tree(raw, r)
	if root == nil {
		return read, nil, r.refusals
	}
	noun := d.Root.Shape().Noun
	switch key, kind := root.Key("kind"); {
	case root.Form != Mapping:
	case kind == nil:
		r.refuse(root, "", "no-kind", fmt.Sprintf("it has no `kind`: %s opens with `kind: %s`", noun, d.Kind), "")
	case kind.Form != Text || kind.Text != d.Kind:
		r.refuse(key, "", "other-kind", "its kind is not `"+d.Kind+"`", "")
	}
	read = d.Root.read(root, "", r)
	return read, root, r.refusals.sorted()
}

func (d Document[T]) Judge(file string, raw []byte) (*Node, Refusals) {
	_, root, refusals := d.Parse(file, raw)
	return root, refusals
}

func (d Document[T]) Properties() []Property {
	return d.whole()
}

func (d Document[T]) Gone() []Hint { return d.Retired }
