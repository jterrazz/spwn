package domain

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"maps"
	"regexp"
	"slices"
	"strings"

	"spwn.sh/core/machine/machinefile/contract"
)

var bare = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{0,62}$`)

// invariant: a word names a file of the Library when it says its source, `@<source>/<name>`, or is a bare name, small
// letters, digits and dashes with no dot and no slash, the owner's own; any other word is a path of the project, so
// `./dev` names the project's file where `dev` names his Library's.
func Library(word string) bool {
	return strings.HasPrefix(word, "@") || bare.MatchString(word)
}

// invariant: a file is planned whole or not at all: one key nothing owns refuses it, by the name of that key, before
// any owner is asked. The keys are planned in the order of their names, so a plan reads the same twice.
func Ordered(declared, owned []string) ([]string, error) {
	keys := slices.Sorted(slices.Values(declared))
	for _, key := range keys {
		if !slices.Contains(owned, key) {
			return nil, contract.UnknownKey.Of(key)
		}
	}
	return keys, nil
}

// invariant: a key is planned after every key it waits on that the plan holds, and otherwise in the order of the
// names, so a plan still reads the same twice; keys that wait on each other, through any number of others, are
// refused by the loop they make, before any owner is asked.
func Waiting(names []string, waits map[string][]string) ([]string, error) {
	ordered := make([]string, 0, len(names))
	state := map[string]int{}
	var visit func(name string, path []string) error
	visit = func(name string, path []string) error {
		switch state[name] {
		case 1:
			loop := append(path[slices.Index(path, name):], name)
			return contract.WaitsOnItself.Of(strings.Join(loop, " -> "))
		case 2:
			return nil
		}
		state[name] = 1
		for _, waited := range slices.Sorted(slices.Values(waits[name])) {
			if !slices.Contains(names, waited) {
				continue
			}
			if err := visit(waited, append(path, name)); err != nil {
				return err
			}
		}
		state[name] = 2
		ordered = append(ordered, name)
		return nil
	}
	for _, name := range slices.Sorted(slices.Values(names)) {
		if err := visit(name, nil); err != nil {
			return nil, err
		}
	}
	return ordered, nil
}

// value: the word of a file that names the files it extends, by their paths in the project; the brick's own, never a
// key, and the most files a line of them may hold, and a chain may read.
const (
	Extends = "extends"
	deepest = 8
	most    = 32
)

type Given = contract.Given

type resolver struct {
	read  func(file string) (map[string]json.RawMessage, error)
	done  map[string]map[string]Given
	below map[string][]string
}

// invariant: a key of a chain is the file's own when it holds it; else the one its parents give, a parent that extends
// another giving it over that other; two parents neither of which extends the other give it alike or the chain is
// refused, by both their names. A file is read once however many files extend it; a loop is refused around itself, a
// line deeper than eight files or a chain of more than thirty-two is refused, and nothing of a refused chain is given.
func Resolve(file string, read func(file string) (map[string]json.RawMessage, error)) (map[string]Given, error) {
	r := resolver{read: read, done: map[string]map[string]Given{}, below: map[string][]string{}}
	return r.walk(file, nil)
}

func (r *resolver) walk(file string, path []string) (map[string]Given, error) {
	if at := slices.Index(path, file); at >= 0 {
		return nil, contract.BadExtends.Of("a loop: " + strings.Join(append(slices.Clone(path[at:]), file), " -> "))
	}
	if keys, done := r.done[file]; done {
		return keys, nil
	}
	if len(path) >= deepest {
		return nil, contract.BadExtends.Of(fmt.Sprintf("%s: a line deeper than %d files", file, deepest))
	}
	if len(r.done) >= most {
		return nil, contract.BadExtends.Of(fmt.Sprintf("%s: a chain of more than %d files", file, most))
	}
	read, err := r.read(file)
	if err != nil {
		return nil, err
	}
	own, parents, err := extending(file, read)
	if err != nil {
		return nil, err
	}
	r.done[file] = nil
	given := map[string][]Given{}
	for _, parent := range parents {
		keys, err := r.walk(parent, append(slices.Clone(path), file))
		if err != nil {
			return nil, err
		}
		r.below[file] = append(append(r.below[file], parent), r.below[parent]...)
		for key, one := range keys {
			given[key] = append(given[key], one)
		}
	}
	keys := map[string]Given{}
	for _, key := range slices.Sorted(maps.Keys(given)) {
		one, err := r.merged(key, given[key])
		if err != nil {
			return nil, err
		}
		keys[key] = one
	}
	for key, document := range own {
		keys[key] = Given{Document: document, File: file}
	}
	r.done[file] = keys
	return keys, nil
}

// invariant: of what parents give a key, what a file below another one gives is left out, the same file's counts
// once, and what is left gives it alike or is refused.
func (r *resolver) merged(key string, candidates []Given) (Given, error) {
	var kept []Given
	for _, one := range candidates {
		over := slices.ContainsFunc(candidates, func(other Given) bool { return slices.Contains(r.below[other.File], one.File) })
		if !over && !slices.ContainsFunc(kept, func(k Given) bool { return k.File == one.File }) {
			kept = append(kept, one)
		}
	}
	for _, other := range kept[1:] {
		if !bytes.Equal(other.Document, kept[0].Document) {
			return Given{}, contract.BadExtends.Of(fmt.Sprintf("%s and %s give %s differently, and neither extends the other", kept[0].File, other.File, key))
		}
	}
	return kept[0], nil
}

// invariant: `extends` names one file or a list of them, by their paths; any other document under it refuses the file.
func extending(file string, read map[string]json.RawMessage) (map[string]json.RawMessage, []string, error) {
	own := maps.Clone(read)
	raw, says := own[Extends]
	delete(own, Extends)
	if !says {
		return own, nil, nil
	}
	var one string
	if json.Unmarshal(raw, &one) == nil && one != "" {
		return own, []string{one}, nil
	}
	var many []string
	if err := json.Unmarshal(raw, &many); err != nil || slices.Contains(many, "") {
		return nil, nil, contract.BadFile.Of(file + ": extends names a file of the project, or a list of them, by their paths")
	}
	return own, many, nil
}

// value: the parts of a machine's life a plan reads, in the order a machine lives them; the last is the one read
// when none is named.
var phases = []string{"image", "boot", "apply"}

// invariant: a phase named is one of the three, and none named is apply.
func PhaseOf(named string) (string, error) {
	switch {
	case named == "":
		return phases[len(phases)-1], nil
	case !slices.Contains(phases, named):
		return "", contract.BadPhase.Of(named)
	}
	return named, nil
}

// invariant: a path below a key is read in the document as it is written, one name at a time: in a mapping, the value
// of that name; in a list, the entry that is that name itself, or the entry that is a mapping of that one name, its
// value. Whatever the path reaches is said whole, with everything under it; a name the document does not hold there is
// no value, never an error.
func Under(document json.RawMessage, path string) (json.RawMessage, bool) {
	for name := range strings.SplitSeq(path, ".") {
		var mapping map[string]json.RawMessage
		if json.Unmarshal(document, &mapping) == nil && mapping != nil {
			value, held := mapping[name]
			if !held {
				return nil, false
			}
			document = value
			continue
		}
		var list []json.RawMessage
		if json.Unmarshal(document, &list) != nil {
			return nil, false
		}
		found := false
		for _, entry := range list {
			if value, held := named(entry, name); held {
				document, found = value, true
				break
			}
		}
		if !found {
			return nil, false
		}
	}
	return document, true
}

// value: an entry of a list read for a name: the name itself, said whole, or a mapping of that one name, said by its
// value.
func named(entry json.RawMessage, name string) (json.RawMessage, bool) {
	var said string
	if json.Unmarshal(entry, &said) == nil {
		return entry, said == name
	}
	var one map[string]json.RawMessage
	if json.Unmarshal(entry, &one) != nil || len(one) != 1 {
		return nil, false
	}
	value, held := one[name]
	return value, held
}

// invariant: a key that names no phase is planned in apply.
func In(phase, part string) bool {
	if phase == "" {
		phase = phases[len(phases)-1]
	}
	return phase == part
}

// invariant: what a removal may take back is what the record lists and the wanted document does not, each item once,
// in the order of their names.
func Gone(recorded, wanted []string) []string {
	var gone []string
	for _, item := range recorded {
		if !slices.Contains(wanted, item) && !slices.Contains(gone, item) {
			gone = append(gone, item)
		}
	}
	slices.Sort(gone)
	return gone
}

// invariant: the digest names one plan: the machine, the file and every step in its order, each by its key, its
// words, its command and whether it runs as root. Two plans that differ in any of them never share it, and the same
// plan read twice gives it twice.
func Digest(machine, file string, steps []contract.Step) string {
	written, _ := json.Marshal(struct {
		Machine string          `json:"machine"`
		File    string          `json:"file"`
		Steps   []contract.Step `json:"steps"`
	}{machine, file, steps})
	sum := sha256.Sum256(written)
	return hex.EncodeToString(sum[:8])
}

// invariant: a plan is told in one line, each step in its order by its key, its words and its exact command, an admin
// step and a step that takes back marked so; a plan with no step says it does nothing.
func Told(steps []contract.Step) string {
	if len(steps) == 0 {
		return "nothing to do"
	}
	told := make([]string, len(steps))
	for i, step := range steps {
		run := step.Run
		if step.Root {
			run = "as root: " + run
		}
		key := step.Key
		if step.Removes {
			key += ", taken back"
		}
		told[i] = key + ": " + step.Does + " (" + run + ")"
	}
	return strings.Join(told, "; ")
}
