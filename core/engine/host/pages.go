package host

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"sync"

	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
)

// value: the input of a call a page passes on when the face picked it and the call declares it: the span its document
// offers.
const spanInput = "span"

// value: what reads a page of blocks for a machine, under the span picked; nil for a page whose body is code, which has
// no document.
// invariant: a page is read as any caller reads its part: the call the page names is asked through the handle of the
// part, its answer is written as the wire writes it, and the presenter is handed those bytes and nothing else. A
// document that is not sound, or that the pattern of the page does not hold, is refused here and reaches no face.
func Reads(e extension.Extension, shown extension.Page, open Open) func(ctx context.Context, machine, span string) (extension.Document, error) {
	if shown.Blocks == nil {
		return nil
	}
	return func(ctx context.Context, machine, span string) (extension.Document, error) {
		written, err := answered(ctx, e, shown, open, machine, span)
		if err != nil {
			return extension.Document{}, err
		}
		return presented(shown, shown.Blocks, written)
	}
}

// value: what reads a page over every machine of a scope, under the span picked; nil for a page read one machine at a
// time.
// invariant: the read written for one machine is asked of each machine of the scope at once, and a read never waits on
// another: each answer is a row, in the order the machines are given, and a machine whose part refused, or that could
// not be reached, is a row that says why. Only a presenter or a document that fails fails the page.
func Every(e extension.Extension, shown extension.Page, open Open) func(ctx context.Context, machines []string, scope, span string) (extension.Document, error) {
	if shown.Every == nil || shown.Blocks == nil {
		return nil
	}
	return func(ctx context.Context, machines []string, scope, span string) (extension.Document, error) {
		rows := make([]extension.Row[json.RawMessage], len(machines))
		var wait sync.WaitGroup
		for i, machine := range machines {
			wait.Go(func() {
				rows[i] = row(ctx, e, shown, open, machine, span)
			})
		}
		wait.Wait()
		written, err := json.Marshal(extension.Scoped[json.RawMessage]{Scope: scope, Rows: rows})
		if err != nil {
			return extension.Document{}, err
		}
		return presented(shown, shown.Every, written)
	}
}

func row(ctx context.Context, e extension.Extension, shown extension.Page, open Open, machine, span string) extension.Row[json.RawMessage] {
	written, err := answered(ctx, e, shown, open, machine, span)
	if err == nil {
		raw := json.RawMessage(written)
		return extension.Row[json.RawMessage]{Target: machine, Answer: &raw}
	}
	var refused *failure.Error
	if errors.As(err, &refused) {
		return extension.Row[json.RawMessage]{Target: machine, Missed: &extension.Missed{Code: string(refused.Mode.Code), Why: refused.Mode.When}}
	}
	return extension.Row[json.RawMessage]{Target: machine, Missed: &extension.Missed{Why: err.Error()}}
}

func answered(ctx context.Context, e extension.Extension, shown extension.Page, open Open, machine, span string) ([]byte, error) {
	for _, handler := range Calls(e, open, nil, false) {
		if handler.Meta().Name != shown.Answers {
			continue
		}
		input := map[string]string{"machine": machine}
		if span != "" && slices.ContainsFunc(handler.Meta().Inputs, func(in call.Input) bool { return in.Name == spanInput }) {
			input[spanInput] = span
		}
		asked, err := json.Marshal(input)
		if err != nil {
			return nil, err
		}
		answer, err := handler.Invoke(ctx, asked, nil)
		if err != nil {
			return nil, err
		}
		return json.Marshal(answer)
	}
	return nil, fmt.Errorf("the page %s is answered by %s, which no call of %s is", shown.ID, shown.Answers, e.Name)
}

func presented(shown extension.Page, presenter func(json.RawMessage) (extension.Document, error), written []byte) (extension.Document, error) {
	document, err := presenter(written)
	if err != nil {
		return extension.Document{}, fmt.Errorf("the presenter of the page %s: %w", shown.ID, err)
	}
	if err := document.Sound(); err != nil {
		return extension.Document{}, fmt.Errorf("the page %s: %w", shown.ID, err)
	}
	if err := document.Fits(shown.Pattern); err != nil {
		return extension.Document{}, fmt.Errorf("the page %s: %w", shown.ID, err)
	}
	if err := Offers(shown.ID, shown.Acts, document); err != nil {
		return extension.Document{}, err
	}
	return document, nil
}

// invariant: a document reaches a face only if every call its buttons make is one of the acts its page declares; a
// page that declares none, a list of a space among them, offers no button that makes a call.
func Offers(id string, acts []string, document extension.Document) error {
	written, err := json.Marshal(document)
	if err != nil {
		return fmt.Errorf("the page %s: %w", id, err)
	}
	var tree any
	if err := json.Unmarshal(written, &tree); err != nil {
		return fmt.Errorf("the page %s: %w", id, err)
	}
	for _, act := range asked(tree) {
		if !slices.Contains(acts, act) {
			return fmt.Errorf("the page %s offers the call %s, which is none of the acts it declares", id, act)
		}
	}
	return nil
}

// value: the name of every call a button of a document makes, read from the document as a face is sent it: a button
// is the one value of a document that names a call.
func asked(tree any) []string {
	var calls []string
	switch node := tree.(type) {
	case map[string]any:
		if name, named := node["call"].(string); named {
			calls = append(calls, name)
		}
		for _, value := range node {
			calls = append(calls, asked(value)...)
		}
	case []any:
		for _, value := range node {
			calls = append(calls, asked(value)...)
		}
	}
	return calls
}
