package command

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"slices"

	"spwn.sh/core/kernel/failure"
)

type errorDocument struct {
	Error struct {
		Code    failure.Code `json:"code"`
		Type    failure.Type `json:"type"`
		Subject string       `json:"subject"`
		When    string       `json:"when"`
		Repair  string       `json:"repair"`
		Cause   string       `json:"cause,omitempty"`
	} `json:"error"`
}

type envelope struct {
	Data     any `json:"data"`
	Citation any `json:"citation"`
}

// invariant: `Run` is the program written for a brick's specification, which reads its streams without a face: each
// answer as text, or one envelope a line with `--json`, and a failure by its sentence. What a person reads is the
// command line's to draw, through `Answer`.
func (p Program) Run(ctx context.Context, args []string) failure.Exit {
	asJSON := slices.Contains(args, "--json")
	args = slices.DeleteFunc(slices.Clone(args), func(word string) bool { return word == "--json" })
	seen := 0
	err := p.Answer(ctx, args, func(a Answer) {
		switch {
		case a.Call == "":
			fmt.Fprint(p.Out, a.Words)
		case asJSON:
			writeJSON(p.Out, envelope{Data: a.Document})
		default:
			if seen++; seen > 1 {
				fmt.Fprintln(p.Out)
			}
			fmt.Fprint(p.Out, text(a.Document))
		}
	})
	if err == nil {
		return failure.ExitOK
	}
	e := failure.From(err)
	if asJSON {
		writeJSON(p.Out, failed(e))
	} else {
		fmt.Fprint(p.Err, sentence(e)+"\n  repair: "+e.Mode.Repair+"\n")
	}
	return e.Mode.Type.Exit()
}

// value: the sentence of a failure, then what it is about, then why: a cause that is a failure itself is told by its
// own sentence, and never by its code.
func sentence(e *failure.Error) string {
	said := e.Mode.When
	if e.Subject != "" {
		said += ": " + e.Subject
	}
	var declared *failure.Error
	switch {
	case e.Cause == nil:
	case errors.As(e.Cause, &declared):
		said += ": " + sentence(declared)
	default:
		said += ": " + e.Cause.Error()
	}
	return said
}

func failed(e *failure.Error) errorDocument {
	var document errorDocument
	document.Error.Code, document.Error.Type, document.Error.Subject = e.Mode.Code, e.Mode.Type, e.Subject
	document.Error.When, document.Error.Repair = e.Mode.When, e.Mode.Repair
	if e.Cause != nil {
		document.Error.Cause = e.Cause.Error()
	}
	return document
}

func writeJSON(w io.Writer, document any) {
	encoder := json.NewEncoder(w)
	encoder.SetEscapeHTML(false)
	_ = encoder.Encode(document)
}
