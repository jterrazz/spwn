package call

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"reflect"
	"slices"
	"strings"

	"spwn.sh/core/failure"
)

// value: one call, stated once in its brick's contract. The command, its help
// and the brick's skill are derived from it; nothing else restates a line.
type Declaration[In, Out any] struct {
	// invariant: `<brick>.<verb>`.
	Name    string
	Summary string
	// value: the words after the program's name.
	Example string
	Errors  []failure.Mode
}

// value: one field of a call's In, named by its `json` tag; `call:"argument"`
// makes it a positional word of the command, `call:"flag"` a `--name value`.
type Input struct {
	Name     string
	Argument bool
	Help     string
}

type Meta struct {
	Name    string
	Summary string
	Example string
	Errors  []failure.Mode
	Inputs  []Input
}

func (m Meta) Brick() string {
	brick, _, _ := strings.Cut(m.Name, ".")
	return brick
}

func (m Meta) Verb() string {
	_, verb, _ := strings.Cut(m.Name, ".")
	return verb
}

type Handler interface {
	Meta() Meta
	Invoke(ctx context.Context, in json.RawMessage) (any, error)
}

var (
	BadInput = failure.Mode{
		Code:   "call.bad-input",
		Type:   failure.Refused,
		When:   "the input is not the document the call reads",
		Repair: "send only the inputs the call's help lists",
	}
	Undeclared = failure.Mode{
		Code:   "call.undeclared-failure",
		Type:   failure.Failed,
		When:   "the call failed in a way its declaration does not list",
		Repair: "report it: the brick owes this failure a declared code and a repair",
	}
)

// invariant: a declaration that cannot be derived from is refused when the
// program is composed, never when a user runs the call.
func Bind[In, Out any](d Declaration[In, Out], run func(context.Context, In) (Out, error)) Handler {
	inputs, err := inputsOf(reflect.TypeFor[In]())
	if err != nil {
		panic(fmt.Sprintf("call: %s: %v", d.Name, err))
	}
	if brick, verb, ok := strings.Cut(d.Name, "."); !ok || brick == "" || verb == "" {
		panic(fmt.Sprintf("call: %q is not named <brick>.<verb>", d.Name))
	}
	return bound[In, Out]{
		meta: Meta{Name: d.Name, Summary: d.Summary, Example: d.Example, Errors: d.Errors, Inputs: inputs},
		run:  run,
	}
}

func inputsOf(in reflect.Type) ([]Input, error) {
	if in.Kind() != reflect.Struct {
		return nil, fmt.Errorf("its input %s is not a struct", in)
	}
	inputs := make([]Input, 0, in.NumField())
	for i := range in.NumField() {
		field := in.Field(i)
		name, _, _ := strings.Cut(field.Tag.Get("json"), ",")
		how := field.Tag.Get("call")
		switch {
		case field.Type.Kind() != reflect.String:
			return nil, fmt.Errorf("input %s is not a string, the one kind this seed derives", field.Name)
		case name == "":
			return nil, fmt.Errorf("input %s has no json name", field.Name)
		case how != "argument" && how != "flag":
			return nil, fmt.Errorf("input %s is neither `call:\"argument\"` nor `call:\"flag\"`", field.Name)
		}
		inputs = append(inputs, Input{Name: name, Argument: how == "argument", Help: field.Tag.Get("help")})
	}
	return inputs, nil
}

type bound[In, Out any] struct {
	meta Meta
	run  func(context.Context, In) (Out, error)
}

func (b bound[In, Out]) Meta() Meta { return b.meta }

func (b bound[In, Out]) Invoke(ctx context.Context, raw json.RawMessage) (any, error) {
	var in In
	if len(raw) > 0 {
		decoder := json.NewDecoder(bytes.NewReader(raw))
		decoder.DisallowUnknownFields()
		if err := decoder.Decode(&in); err != nil {
			return nil, BadInput.Because(b.meta.Name, err)
		}
	}
	out, err := b.run(ctx, in)
	if err != nil {
		return nil, b.declared(err)
	}
	return out, nil
}

// invariant: a call fails only by a mode its declaration lists.
func (b bound[In, Out]) declared(err error) error {
	var e *failure.Error
	if errors.As(err, &e) && slices.ContainsFunc(b.meta.Errors, func(m failure.Mode) bool { return m.Code == e.Mode.Code }) {
		return e
	}
	return Undeclared.Because(b.meta.Name, err)
}
