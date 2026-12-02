package channel

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"slices"
	"strings"

	"spwn.sh/core/kernel/schema"
)

// value: the format of a mark: a mark of another format is another mark, so a change in how marks are taken is a
// difference two builds see.
const marking = "spwn channel 1\n"

// invariant: the description two builds exchange is canonical: the words that describe a document (a sentence, a
// noun, a role) are left out, every list of keys is in the order of the keys, and the JSON holds no space, so the same
// channel is the same bytes on any build, whatever order its Go declares it in.
func Canonical(d Description) []byte {
	d.Needs = slices.Sorted(slices.Values(d.Needs))
	if d.Needs == nil {
		d.Needs = []string{}
	}
	calls := make([]Call, len(d.Calls))
	for i, c := range d.Calls {
		c.Reads, c.Answers = bare(c.Reads), bare(c.Answers)
		if c.Fails == nil {
			c.Fails = []string{}
		}
		c.Fails = slices.Sorted(slices.Values(c.Fails))
		calls[i] = c
	}
	slices.SortFunc(calls, func(a, b Call) int { return strings.Compare(a.Name, b.Name) })
	d.Calls = calls
	written, err := json.Marshal(d)
	if err != nil {
		panic(fmt.Sprintf("channel: %s cannot be written: %v", d.Channel, err))
	}
	return written
}

func bare(s schema.Shape) schema.Shape {
	s.Noun, s.Says = "", ""
	if s.Of != nil {
		of := bare(*s.Of)
		s.Of = &of
	}
	limits := make([]schema.Limit, len(s.Limits))
	for i, l := range s.Limits {
		l.Says = ""
		limits[i] = l
	}
	s.Limits = limits
	words := make([]schema.Meaning, len(s.Words))
	for i, w := range s.Words {
		words[i] = schema.Meaning{Value: w.Value}
	}
	slices.SortFunc(words, func(a, b schema.Meaning) int { return strings.Compare(a.Value, b.Value) })
	s.Words = words
	fields := make([]schema.Field, len(s.Fields))
	for i, f := range s.Fields {
		f.Says, f.Role, f.Shape = "", schema.Label, bare(f.Shape)
		fields[i] = f
	}
	slices.SortFunc(fields, func(a, b schema.Field) int { return strings.Compare(a.Key, b.Key) })
	s.Fields = fields
	groups := make([]schema.Choice, len(s.Groups))
	for i, g := range s.Groups {
		groups[i] = schema.Choice{ID: g.ID, Arms: slices.Sorted(slices.Values(g.Arms))}
	}
	slices.SortFunc(groups, func(a, b schema.Choice) int { return strings.Compare(a.ID, b.ID) })
	s.Groups = groups
	rules := slices.Clone(s.Rules)
	slices.SortFunc(rules, func(a, b schema.Across) int { return strings.Compare(a.ID, b.ID) })
	s.Rules = rules
	return s
}

// invariant: a mark is taken from the canonical description and from nothing else, never written by hand.
func Mark(d Description) string {
	return sum(Canonical(d))
}

func sum(canonical []byte) string {
	digest := sha256.Sum256(append([]byte(marking), canonical...))
	return "sha256:" + hex.EncodeToString(digest[:])
}

// invariant: a description another build sends is read strictly and held to the mark it announced: bytes that do not
// hash to that mark are a lie, and are refused before a word of them is said.
func Verify(channel, mark string, described []byte) (Description, error) {
	if got := sum(described); got != mark {
		return Description{}, fmt.Errorf("the description of %s does not hash to the mark it was announced with (%s, and it hashes to %s)", channel, mark, got)
	}
	var d Description
	decoder := json.NewDecoder(bytes.NewReader(described))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&d); err != nil {
		return Description{}, fmt.Errorf("the description of %s is not a description: %v", channel, err)
	}
	if d.Channel != channel {
		return Description{}, fmt.Errorf("the description announced as %s describes %s", channel, d.Channel)
	}
	if !bytes.Equal(Canonical(d), described) {
		return Description{}, fmt.Errorf("the description of %s is not written canonically", channel)
	}
	return d, nil
}
