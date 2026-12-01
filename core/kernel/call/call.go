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

	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
)

// value: one call, stated once in its brick's contract. The command, its help and the brick's skill are derived
// from it; nothing else restates a line.
type Declaration[In, Out any] struct {
	// invariant: `<brick>.<verb>`.
	Name    string
	Summary string
	// value: the words after the program's name.
	Example string
	Errors  []failure.Mode
	// value: what the call destroys, for the input it is given; nil for a call that destroys nothing. A call that
	// states it runs only once the word is given.
	Confirm func(in In) confirmation.Action
	// value: the argument a person types again after `--confirm` to give the word, for a call that destroys what one
	// name says; empty for a call whose word is `--yes`.
	Names string
	// value: the word a person types after `--confirm` to give the word, for a call that destroys what no argument
	// names: the command's own word, `reset` for `memory.reset`. Empty for a call whose word is a name or `--yes`.
	Word string
	// value: the input that makes the call ask its word: the call asks it only when that input holds the word, and
	// asks nothing otherwise (the audience of a share, which asks `public` of a public share alone). Empty for a call
	// that always asks its word.
	When string
	// value: the switch of a call confirmed by `--yes` that, given, makes it erase what the machine it acts on holds:
	// then its word is that machine's name typed again after `--confirm`, and `--yes` is refused. Empty for a call
	// whose word never changes.
	Erases string
	// value: a paired Mac may ask it. A call not marked is local: it is answered at this Mac alone, every far device
	// is refused it before its handler runs, whatever it was paired for, and no channel holds it.
	Far bool
	// value: whether the input names a path of the Mac that answers the call; nil for a call that never names one. A
	// far call asked with such an input is refused to every far device before its handler runs, whatever it was
	// paired for and whatever word it gives: a path of a Mac is reached from that Mac alone.
	Here func(in In) bool
	// value: the call changes the machine it is asked on though it asks no word and answers no plan: a machine the
	// released Spwn still holds refuses it, as it refuses every call that asks or plans.
	Acts bool
}

// value: one field of a call's In, named by its `json` tag; `call:"argument"` makes it a positional word of the
// command, `call:"argument,optional"` one that may be left out, after every other argument, `call:"words"` the last
// of them, which takes every word left, joined by one space, or each kept as one word when it is held by a list of
// strings, `call:"flag"` a `--name value`, `call:"switch"` a `--name` that holds no
// value, `true` when it is given, and `call:"on"` the machine the call acts on, typed `--on <machine>`, one at most. A flag or a switch may also be written by one letter, its `short:"m"`, as
// `-m value`, or `-f` for a switch. A flag held by a pointer to a string is nil when it is not given, so the call
// tells it from a flag given empty. A flag held by a list of strings is given as many times as there are values, each
// `--name value` adding one in the order typed.
type Input struct {
	Name string
	// value: the input is the machine the call acts on, typed as `--on <machine>` by every command that takes it and
	// left out for This Mac; only the core gives it: a brick of a space by `call:"on"`, and the host to every call of
	// an extension.
	On       bool
	Argument bool
	Rest     bool
	Optional bool
	Switch   bool
	Many     bool
	Help     string
	Short    string
}

// value: what a call that changes something would do, said before anything changes: its steps in their order, and
// the files it would write.
type Plan struct {
	Steps  []string `json:"steps"`
	Writes []string `json:"writes"`
}

type planning struct{}

// value: a context in which a call answers its plan and changes nothing.
func Planning(ctx context.Context) context.Context { return context.WithValue(ctx, planning{}, true) }

// value: the context a plan reads what is in: the calls it asks answer as they are, never their plan; the plan itself
// still changes nothing.
func Reading(ctx context.Context) context.Context { return context.WithValue(ctx, planning{}, false) }

func IsPlanning(ctx context.Context) bool {
	asked, _ := ctx.Value(planning{}).(bool)
	return asked
}

// value: the letters every command already takes for itself, the help, the answer yes and the quiet form, which
// no input may be written by.
var reserved = []string{"h", "y", "q"}

type Meta struct {
	Name    string
	Summary string
	Example string
	Errors  []failure.Mode
	Inputs  []Input
	// value: the call asks for the word before it runs.
	Confirms bool
	// value: the argument typed again after `--confirm` to give the word; empty when the word is `--yes`.
	Names string
	// value: the word typed after `--confirm` of a call that destroys what no argument names; empty for any other.
	Word string
	// value: the input that, holding the word, makes the call ask it; empty when the word is always asked.
	When string
	// value: the switch that, given, makes the word the name of the machine typed again after `--confirm`.
	Erases string
	// value: a paired Mac may ask the call; one not marked is answered at this Mac alone.
	Far bool
	// value: whether the input, as it is sent, names a path of the Mac that answers; an input that does not read as
	// the call's document is said to. Nil for a call that never names one; it is no document, so it never crosses a wire.
	Here func(in json.RawMessage) bool `json:"-"`
	// value: the call answers many times, each answer the whole document so far.
	Watch bool
	// value: the call answers through each, once when its input does not ask it to follow, then each new part as it
	// comes until it is interrupted.
	Follows bool
	// value: the call answers its plan instead, and changes nothing, when it is asked in a context that plans.
	Plans bool
	// value: the call changes the machine it is asked on, though it may ask no word and answer no plan.
	Acts bool
	// value: the documents the call reads and answers, for what is generated from them.
	Reads   reflect.Type
	Answers reflect.Type
}

// value: the call asks its word for this input: always, or when the input it is asked by holds the word.
func (m Meta) Worded(raw json.RawMessage) bool {
	return m.Word != "" && (m.When == "" || Field(raw, m.When) == m.Word)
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
	// invariant: a call answers once, by its return; a watch answers through each, as many times as its document
	// changes, and returns nothing when its source ends or its context is done.
	Invoke(ctx context.Context, in json.RawMessage, each func(document any)) (any, error)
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
	Unknown = failure.Mode{
		Code:   "call.unknown",
		Type:   failure.NotFound,
		When:   "the program lists no brick that answers this call",
		Repair: "list the brick that owns the call in the program's composition",
	}
)

// invariant: a declaration that cannot be derived from is refused when the program is composed, never when a user
// runs the call.
func Bind[In, Out any](d Declaration[In, Out], run func(context.Context, In) (Out, error)) Handler {
	return bound[In, Out]{meta: metaOf(d, false), confirm: d.Confirm, run: func(ctx context.Context, in In, _ func(any)) (any, error) {
		return run(ctx, in)
	}}
}

// invariant: a call that plans answers, in a context that plans, what plan says it would do, before any word is asked
// of it, and runs nothing.
func BindPlan[In, Out any](d Declaration[In, Out], run func(context.Context, In) (Out, error), plan func(context.Context, In) (Plan, error)) Handler {
	b := Bind(d, run).(bound[In, Out])
	b.meta.Plans, b.plan = true, plan
	return b
}

func BindWatch[In, Out any](d Declaration[In, Out], run func(ctx context.Context, in In, each func(Out)) error) Handler {
	return bound[In, Out]{meta: metaOf(d, true), confirm: d.Confirm, run: func(ctx context.Context, in In, each func(any)) (any, error) {
		return nil, run(ctx, in, func(document Out) { each(document) })
	}}
}

func BindFollow[In, Out any](d Declaration[In, Out], run func(ctx context.Context, in In, each func(Out)) error) Handler {
	b := BindWatch(d, run).(bound[In, Out])
	b.meta.Watch, b.meta.Follows = false, true
	return b
}

func metaOf[In, Out any](d Declaration[In, Out], watch bool) Meta {
	inputs, err := inputsOf(reflect.TypeFor[In]())
	if err != nil {
		panic(fmt.Sprintf("call: %s: %v", d.Name, err))
	}
	if brick, verb, ok := strings.Cut(d.Name, "."); !ok || brick == "" || verb == "" {
		panic(fmt.Sprintf("call: %q is not named <brick>.<verb>", d.Name))
	}
	if d.Names != "" && (d.Confirm == nil || !slices.ContainsFunc(inputs, func(in Input) bool { return in.Name == d.Names && in.Argument && !in.Optional })) {
		panic(fmt.Sprintf("call: %s is confirmed by %q, which is no argument it needs, or it destroys nothing", d.Name, d.Names))
	}
	if d.Erases != "" && (d.Confirm == nil || d.Names != "" || !slices.ContainsFunc(inputs, func(in Input) bool { return in.Name == d.Erases && in.Switch })) {
		panic(fmt.Sprintf("call: %s erases by %q, which is no switch it takes, or it is confirmed by no word, or by a name already", d.Name, d.Erases))
	}
	if d.Word != "" && (d.Confirm == nil || d.Names != "" || d.Erases != "" || strings.ContainsAny(d.Word, " =") || strings.HasPrefix(d.Word, "-")) {
		panic(fmt.Sprintf("call: %s is confirmed by the word %q, which is no word one types, or it destroys nothing, or it is confirmed by a name already", d.Name, d.Word))
	}
	if d.When != "" && (d.Word == "" || !slices.ContainsFunc(inputs, func(in Input) bool { return in.Name == d.When && !in.Argument && !in.Switch && !in.On })) {
		panic(fmt.Sprintf("call: %s asks its word when %q holds it, which is no flag it takes, or it declares no word", d.Name, d.When))
	}
	return Meta{Name: d.Name, Summary: d.Summary, Example: d.Example, Errors: d.Errors, Inputs: inputs, Confirms: d.Confirm != nil, Names: d.Names, Word: d.Word, When: d.When, Erases: d.Erases, Far: d.Far, Here: here(d.Here), Acts: d.Acts, Watch: watch, Reads: reflect.TypeFor[In](), Answers: reflect.TypeFor[Out]()}
}

func here[In any](names func(In) bool) func(json.RawMessage) bool {
	if names == nil {
		return nil
	}
	return func(raw json.RawMessage) bool {
		var in In
		if len(raw) > 0 {
			decoder := json.NewDecoder(bytes.NewReader(raw))
			decoder.DisallowUnknownFields()
			if decoder.Decode(&in) != nil {
				return true
			}
		}
		return names(in)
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
		how, short := field.Tag.Get("call"), field.Tag.Get("short")
		held, optional, many := field.Type, false, false
		switch {
		case how == "argument,optional":
			how, optional = "argument", true
		case how == "flag" && held.Kind() == reflect.Pointer:
			held = held.Elem()
		case (how == "flag" || how == "words") && held.Kind() == reflect.Slice:
			held, many = held.Elem(), true
		}
		argument := how == "argument" || how == "words"
		switch {
		case held.Kind() != reflect.String:
			return nil, fmt.Errorf("input %s is not a string, the one kind this core derives, nor a flag held by a pointer to one or a list of them", field.Name)
		case name == "":
			return nil, fmt.Errorf("input %s has no json name", field.Name)
		case !argument && how != "flag" && how != "switch" && how != "on":
			return nil, fmt.Errorf("input %s is none of `call:\"argument\"`, `call:\"words\"`, `call:\"flag\"`, `call:\"switch\"` and `call:\"on\"`", field.Name)
		case how == "on" && (short != "" || slices.ContainsFunc(inputs, func(in Input) bool { return in.On })):
			return nil, fmt.Errorf("input %s is a second machine the call acts on, or is written by a letter", field.Name)
		case argument && slices.ContainsFunc(inputs, func(in Input) bool { return in.Rest }):
			return nil, fmt.Errorf("input %s is an argument after the words, which take every word left", field.Name)
		case short != "" && argument:
			return nil, fmt.Errorf("input %s is written by a letter and is no flag", field.Name)
		case short != "" && (len(short) != 1 || short[0] < 'a' || short[0] > 'z'):
			return nil, fmt.Errorf("input %s is written by %q, which is not one small letter", field.Name, short)
		case slices.Contains(reserved, short):
			return nil, fmt.Errorf("input %s is written by -%s, which every command takes for itself", field.Name, short)
		case short != "" && slices.ContainsFunc(inputs, func(in Input) bool { return in.Short == short }):
			return nil, fmt.Errorf("input %s is written by -%s, as another input of the call is", field.Name, short)
		case how == "argument" && !optional && slices.ContainsFunc(inputs, func(in Input) bool { return in.Optional }):
			return nil, fmt.Errorf("input %s is an argument needed after one that may be left out", field.Name)
		}
		inputs = append(inputs, Input{Name: name, On: how == "on", Argument: argument, Rest: how == "words", Optional: optional, Switch: how == "switch", Many: many, Help: field.Tag.Get("help"), Short: short})
	}
	return inputs, nil
}

type bound[In, Out any] struct {
	meta    Meta
	confirm func(In) confirmation.Action
	run     func(context.Context, In, func(any)) (any, error)
	plan    func(context.Context, In) (Plan, error)
}

func (b bound[In, Out]) Meta() Meta { return b.meta }

func (b bound[In, Out]) Invoke(ctx context.Context, raw json.RawMessage, each func(any)) (any, error) {
	var in In
	if len(raw) > 0 {
		decoder := json.NewDecoder(bytes.NewReader(raw))
		decoder.DisallowUnknownFields()
		if err := decoder.Decode(&in); err != nil {
			return nil, BadInput.Because(b.meta.Name, err)
		}
	}
	if IsPlanning(ctx) {
		if b.plan == nil {
			return nil, BadInput.Of(b.meta.Name + ": it has no plan")
		}
		planned, err := b.plan(ctx, in)
		if err != nil {
			return nil, b.declared(err)
		}
		return planned, nil
	}
	worded := b.meta.Worded(raw)
	switch {
	case b.confirm == nil || b.meta.When != "" && !worded:
	case worded && !confirmation.IsNamed(ctx):
		return nil, confirmation.WordNeeded.Of(b.meta.Word + ": " + b.confirm(in).Consequence)
	case (b.meta.Names != "" || b.erases(raw)) && !confirmation.IsNamed(ctx):
		return nil, confirmation.NameNeeded.Of(b.confirm(in).Consequence)
	case !confirmation.IsGiven(ctx):
		return nil, confirmation.Needed.Of(b.confirm(in).Consequence)
	}
	if each == nil {
		each = func(any) {}
	}
	out, err := b.run(ctx, in, each)
	if err != nil {
		return nil, b.declared(err)
	}
	return out, nil
}

// invariant: a call erases when its input gives the switch its declaration names, read as the call reads it; a yes
// alone never confirms it, whichever surface sent the yes.
func (b bound[In, Out]) erases(raw json.RawMessage) bool {
	return b.meta.Erases != "" && Field(raw, b.meta.Erases) == "true"
}

// invariant: one input of a document is read as a call decodes the document into its input: the last key that is the
// input's name in any case fills it, and a null leaves it as it was. So what a guard reads of an input and what the
// call acts on are one value, however the keys are written.
func Field(raw json.RawMessage, name string) string {
	value := ""
	for _, held := range Held(raw, name) {
		if string(held) != "null" {
			value = ""
			_ = json.Unmarshal(held, &value)
		}
	}
	return value
}

// value: every value a document gives the input named, in the order written, each key that is its name in any case
// counted: more than one is the input given twice.
func Held(raw json.RawMessage, name string) []json.RawMessage {
	decoder := json.NewDecoder(bytes.NewReader(raw))
	if opened, err := decoder.Token(); err != nil || opened != json.Delim('{') {
		return nil
	}
	var values []json.RawMessage
	for decoder.More() {
		token, err := decoder.Token()
		if err != nil {
			return values
		}
		var held json.RawMessage
		if err := decoder.Decode(&held); err != nil {
			return values
		}
		if key, _ := token.(string); strings.EqualFold(key, name) {
			values = append(values, held)
		}
	}
	return values
}

// invariant: a call fails only by a mode its declaration lists.
func (b bound[In, Out]) declared(err error) error {
	var e *failure.Error
	if errors.As(err, &e) && slices.ContainsFunc(b.meta.Errors, func(m failure.Mode) bool { return m.Code == e.Mode.Code }) {
		return e
	}
	return Undeclared.Because(b.meta.Name, err)
}

// value: the calls a brick may ask of the bricks it needs: the program's own list, handed to each brick when it is
// composed and filled once every brick is.
type Router struct {
	handlers []Handler
}

func (r *Router) List(handlers ...Handler) {
	r.handlers = append(r.handlers, handlers...)
}

// invariant: a brick reaches another through that brick's contract alone: it names the declaration, and never
// sees what answers.
func Ask[In, Out any](ctx context.Context, router *Router, d Declaration[In, Out], in In) (Out, error) {
	var out Out
	raw, err := json.Marshal(in)
	if err != nil {
		return out, BadInput.Because(d.Name, err)
	}
	for _, handler := range router.handlers {
		if handler.Meta().Name != d.Name {
			continue
		}
		answer, err := handler.Invoke(ctx, raw, nil)
		if err != nil {
			return out, err
		}
		out, _ = answer.(Out)
		return out, nil
	}
	return out, Unknown.Of(d.Name)
}
