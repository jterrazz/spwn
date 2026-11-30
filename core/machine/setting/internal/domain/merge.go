package domain

import (
	"bytes"
	"encoding/json"
	"errors"
	"maps"
	"slices"
	"strings"
)

// value: one value a merge wrote into the owner's file, by its path of keys: a value it added, or a container it made
// to hold one.
type Entry struct {
	Path  []string        `json:"path"`
	Value json.RawMessage `json:"value,omitempty"`
	Made  bool            `json:"made,omitempty"`
}

// value: a value of the fragment a merge did not write, since the file already held another there: whose it is, the
// owner's or a setting's that wrote it, by its name.
type Kept struct {
	Path  string
	Whose string
}

// value: the owner, as a kept value says whose it is.
const Owner = "the owner's"

// value: a JSON value with its keys in the order the file holds them.
type node struct {
	keys   []string
	fields map[string]*node
	raw    json.RawMessage
}

// invariant: a merge adds to the owner's file what the fragment holds and the file does not, and nothing else: every
// value the file holds stays, said kept, as another setting's when its record holds it and as the owner's otherwise,
// whatever shape the fragment gives it. Every key keeps its place, and the file is written once, two spaces deep. What
// it wrote is answered, so the taking back removes that and no more.
func Merge(file, fragment []byte, others map[string][]Entry) ([]byte, []Entry, []Kept, error) {
	owner, err := object(file)
	if err != nil {
		return nil, nil, nil, err
	}
	given, err := object(fragment)
	if err != nil {
		return nil, nil, nil, errors.New("the fragment " + err.Error())
	}
	var wrote []Entry
	var kept []Kept
	var into func(held, from *node, path []string)
	into = func(held, from *node, path []string) {
		for _, key := range from.keys {
			at, value := append(slices.Clone(path), key), from.fields[key]
			mine, there := held.fields[key]
			switch {
			case !there:
				held.keys, held.fields[key] = append(held.keys, key), value
				wrote = append(wrote, entries(value, at)...)
			case mine.fields != nil && value.fields != nil:
				into(mine, value, at)
			case !same(mine, value):
				kept = append(kept, Kept{Path: strings.Join(at, "."), Whose: whose(others, at)})
			}
		}
	}
	into(owner, given, nil)
	return owner.encode(""), wrote, kept, nil
}

// invariant: the taking back removes each value the merge wrote that the file still holds as it was written, then each
// container it made that holds nothing any more; a value edited since is left and said by its path, and a container
// the owner put a value in is his and stays.
func Unmerge(file []byte, wrote []Entry) ([]byte, []string, error) {
	owner, err := object(file)
	if err != nil {
		return nil, nil, err
	}
	var edited []string
	for _, made := range []bool{false, true} {
		for i := len(wrote) - 1; i >= 0; i-- {
			entry := wrote[i]
			if entry.Made != made {
				continue
			}
			parent, key := owner.at(entry.Path)
			if parent == nil {
				continue
			}
			value, there := parent.fields[key]
			switch {
			case !there:
			case made && value.fields != nil && len(value.keys) == 0:
				parent.drop(key)
			case made:
			case same(value, &node{raw: entry.Value}):
				parent.drop(key)
			default:
				edited = append(edited, strings.Join(entry.Path, "."))
			}
		}
	}
	return owner.encode(""), edited, nil
}

func whose(others map[string][]Entry, path []string) string {
	for _, name := range slices.Sorted(maps.Keys(others)) {
		for _, entry := range others[name] {
			if !entry.Made && slices.Equal(entry.Path, path) {
				return name + "'s"
			}
		}
	}
	return Owner
}

func entries(value *node, path []string) []Entry {
	if value.fields == nil {
		return []Entry{{Path: path, Value: value.raw}}
	}
	all := []Entry{{Path: path, Made: true}}
	for _, key := range value.keys {
		all = append(all, entries(value.fields[key], append(slices.Clone(path), key))...)
	}
	return all
}

func same(one, other *node) bool {
	return bytes.Equal(one.encode(""), other.encode(""))
}

func (n *node) at(path []string) (*node, string) {
	held := n
	for _, key := range path[:len(path)-1] {
		next, there := held.fields[key]
		if !there || next.fields == nil {
			return nil, ""
		}
		held = next
	}
	return held, path[len(path)-1]
}

func (n *node) drop(key string) {
	delete(n.fields, key)
	n.keys = slices.DeleteFunc(n.keys, func(k string) bool { return k == key })
}

// value: the file read as one object; an empty file is an empty object, and a file that holds no object is refused for
// what it is.
func object(raw []byte) (*node, error) {
	if len(bytes.TrimSpace(raw)) == 0 {
		return &node{fields: map[string]*node{}}, nil
	}
	read, err := parse(raw)
	if err != nil {
		return nil, errors.New("is no JSON: " + err.Error())
	}
	if read.fields == nil {
		return nil, errors.New("holds no object")
	}
	return read, nil
}

func parse(raw json.RawMessage) (*node, error) {
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.UseNumber()
	first, err := decoder.Token()
	if err != nil {
		return nil, err
	}
	if first != json.Delim('{') {
		var compact bytes.Buffer
		if err := json.Compact(&compact, raw); err != nil {
			return nil, err
		}
		return &node{raw: compact.Bytes()}, nil
	}
	read := &node{fields: map[string]*node{}}
	for decoder.More() {
		key, err := decoder.Token()
		if err != nil {
			return nil, err
		}
		var value json.RawMessage
		if err := decoder.Decode(&value); err != nil {
			return nil, err
		}
		child, err := parse(value)
		if err != nil {
			return nil, err
		}
		name := key.(string)
		if _, twice := read.fields[name]; !twice {
			read.keys = append(read.keys, name)
		}
		read.fields[name] = child
	}
	if _, err := decoder.Token(); err != nil {
		return nil, err
	}
	return read, nil
}

func (n *node) encode(indent string) []byte {
	if n.fields == nil {
		var out bytes.Buffer
		if err := json.Indent(&out, n.raw, indent, "  "); err != nil {
			return n.raw
		}
		return out.Bytes()
	}
	if len(n.keys) == 0 && indent == "" {
		return []byte("{}\n")
	}
	if len(n.keys) == 0 {
		return []byte("{}")
	}
	var out bytes.Buffer
	out.WriteString("{\n")
	for i, key := range n.keys {
		name, _ := json.Marshal(key)
		out.WriteString(indent + "  ")
		out.Write(name)
		out.WriteString(": ")
		out.Write(n.fields[key].encode(indent + "  "))
		if i < len(n.keys)-1 {
			out.WriteByte(',')
		}
		out.WriteByte('\n')
	}
	out.WriteString(indent + "}")
	if indent == "" {
		out.WriteByte('\n')
	}
	return out.Bytes()
}
