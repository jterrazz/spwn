package main

import (
	"encoding/json"
	"os"
	"reflect"
	"time"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/channel"
	"spwn.sh/core/kernel/schema"
)

// value: the specimen documents a wire carries, one of each form the oracle's describer reads by reflection.
type tone string

type label string

type shown interface{ shown() }

type lamp struct {
	Lit bool `json:"lit"`
}

type bell struct {
	Loud  float64 `json:"loud"`
	Times []int   `json:"times,omitempty"`
}

func (lamp) shown() {}
func (bell) shown() {}

func (l lamp) MarshalJSON() ([]byte, error) {
	return json.Marshal(struct {
		Kind string `json:"kind"`
		Lit  bool   `json:"lit"`
	}{"lamp", l.Lit})
}

func (b bell) MarshalJSON() ([]byte, error) {
	return json.Marshal(struct {
		Kind  string  `json:"kind"`
		Loud  float64 `json:"loud"`
		Times []int   `json:"times,omitempty"`
	}{"bell", b.Loud, b.Times})
}

type placed struct {
	Where string `json:"where"`
}

type branch struct {
	Name     string    `json:"name"`
	Children []*branch `json:"children"`
}

type specimen struct {
	placed
	Text     string            `json:"text"`
	Tone     tone              `json:"tone"`
	Label    label             `json:"label,omitempty"`
	Shown    []shown           `json:"shown"`
	Count    uint64            `json:"count"`
	Seen     time.Time         `json:"seen"`
	Proof    []byte            `json:"proof"`
	Raw      json.RawMessage   `json:"raw"`
	Anything any               `json:"anything"`
	Pointer  *string           `json:"pointer"`
	Named    map[string][]tone `json:"named"`
	Tree     branch            `json:"tree"`
	Skipped  string            `json:"-"`
	hidden   string
	Untagged bool
}

// value: what the describer of the oracle answers for each document, keyed by the call that reads it.
func described(out string) error {
	_ = specimen{}.hidden
	documents := map[string]reflect.Type{
		"specimen.specimen":  reflect.TypeFor[specimen](),
		"specimen.challenge": reflect.TypeFor[channel.Challenge](),
		"specimen.greeting":  reflect.TypeFor[channel.Greeting](),
		"specimen.hello":     reflect.TypeFor[channel.Hello](),
		"specimen.frame":     reflect.TypeFor[channel.Frame](),
		"specimen.answer":    reflect.TypeFor[channel.Answer](),
		"specimen.describe":  reflect.TypeFor[channel.Describe](),
		"specimen.described": reflect.TypeFor[channel.Description](),
	}
	metas := []call.Meta{}
	for name, t := range documents {
		metas = append(metas, call.Meta{Name: name, Reads: t, Answers: t})
	}
	closed := []schema.Closed{
		schema.WordsOf[tone]("low", "high"),
		schema.OpenText[label](),
		schema.VariantsOf[shown]("kind", lamp{}, bell{}),
		schema.OpenText[schema.Presence](),
	}
	descriptions, err := channel.Of(metas, nil, closed)
	if err != nil {
		return err
	}
	shapes := map[string]schema.Shape{}
	for _, c := range descriptions[0].Calls {
		shapes[c.Name] = c.Reads
	}
	written, err := json.MarshalIndent(shapes, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(out, append(written, '\n'), 0o644)
}
