package channel

import (
	"bytes"
	"encoding/json"
	"fmt"
	"reflect"
	"slices"

	"spwn.sh/core/kernel/schema"
)

// value: the format of the hello, the first word a build reads of another's; a hello of another format is refused
// before anything else of it is read.
const Format = 3

// value: what two builds say first when they meet: the frozen prefix, `spwn` and `link`, read by a reader that knows
// them alone; the build, for the sentence alone; and the mark of each channel, with the guards and what each needs.
type Hello struct {
	Spwn     int                 `json:"spwn"`
	Link     string              `json:"link"`
	Build    Build               `json:"build"`
	Channels map[string]string   `json:"channels"`
	Guards   []string            `json:"guards"`
	Needs    map[string][]string `json:"needs"`
}

// value: which build says hello, as the person who updates one reads it.
type Build struct {
	Version string `json:"version"`
	Commit  string `json:"commit"`
}

// invariant: the mark of the link is taken from the shape of the challenge, the greeting, the hello, the frame and the
// description `link.describe` answers: one of them that changes is another link, and two builds that differ there are
// refused whole.
func LinkMark() string {
	shape := func(t reflect.Type) schema.Shape { return (&describer{}).shape(t, nil) }
	return sum(Canonical(Description{Channel: "link", Guard: true, Calls: []Call{
		{Name: "link.challenge", Answers: shape(reflect.TypeFor[Challenge]())},
		{Name: "link.hello", Reads: shape(reflect.TypeFor[Greeting]()), Answers: shape(reflect.TypeFor[Hello]())},
		{Name: "link.frame", Reads: shape(reflect.TypeFor[Frame]()), Answers: shape(reflect.TypeFor[Answer]())},
		{Name: Describing, Reads: shape(reflect.TypeFor[Describe]()), Answers: shape(reflect.TypeFor[Description]())},
	}}))
}

// value: the hello of a build: its marks, taken from its channels and from nothing else.
func Greet(build Build, channels []Description) Hello {
	h := Hello{Spwn: Format, Link: LinkMark(), Build: build, Channels: map[string]string{}, Guards: []string{}, Needs: map[string][]string{}}
	for _, d := range channels {
		h.Channels[d.Channel] = Mark(d)
		if d.Guard {
			h.Guards = append(h.Guards, d.Channel)
		}
		if len(d.Needs) > 0 {
			h.Needs[d.Channel] = slices.Sorted(slices.Values(d.Needs))
		}
	}
	slices.Sort(h.Guards)
	return h
}

// value: the hello as the bytes on the wire.
func (h Hello) Written() []byte {
	written, err := json.Marshal(h)
	if err != nil {
		panic(fmt.Sprintf("channel: the hello cannot be written: %v", err))
	}
	return written
}

// invariant: a hello is read in two steps: its format first, by a reader that knows that one word, and a hello of
// another format is refused naming both; then the whole of it, strictly, so a word this build does not know is
// refused, never dropped.
func ReadHello(raw []byte) (Hello, error) {
	var prefix struct {
		Spwn *int `json:"spwn"`
	}
	if err := json.Unmarshal(raw, &prefix); err != nil || prefix.Spwn == nil {
		return Hello{}, fmt.Errorf("it is no hello of spwn: its first word is not `spwn`")
	}
	if *prefix.Spwn != Format {
		return Hello{}, fmt.Errorf("its hello is format %d, and this build reads format %d", *prefix.Spwn, Format)
	}
	var h Hello
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&h); err != nil {
		return Hello{}, fmt.Errorf("its hello is format %d and does not read as one: %v", Format, err)
	}
	return h, nil
}
