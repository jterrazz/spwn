package command

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"reflect"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
)

// value: a call asked of a program that runs in another process, as one line: its name, its input, whether the
// word was given, and whether its plan is asked instead.
type asked struct {
	Call      string          `json:"call"`
	Input     json.RawMessage `json:"input,omitempty"`
	Confirmed bool            `json:"confirmed,omitempty"`
	Named     bool            `json:"named,omitempty"`
	Typed     string          `json:"typed,omitempty"`
	Planned   bool            `json:"planned,omitempty"`
}

// value: one line of what that program answers: a document of a watch, or the last line, the answer or the failure.
type answered struct {
	Each    json.RawMessage `json:"each,omitempty"`
	Answer  json.RawMessage `json:"answer,omitempty"`
	Failure *carried        `json:"failure,omitempty"`
}

// value: a failure as it crosses from one process to another, whole: its mode, what it is about, the words of its
// cause, and the failure that cause holds, so that it is told on the other side word for word as it would be here.
type carried struct {
	Code    failure.Code `json:"code"`
	Type    failure.Type `json:"type"`
	When    string       `json:"when"`
	Repair  string       `json:"repair"`
	Subject string       `json:"subject,omitempty"`
	Said    string       `json:"said,omitempty"`
	Holds   *carried     `json:"holds,omitempty"`
}

var Lost = failure.Mode{
	Code:   "command.engine-lost",
	Type:   failure.Failed,
	When:   "the engine stopped answering in the middle of the call",
	Repair: "open Spwn again, then run it again: what finished before it stopped stays done",
}

func carry(e *failure.Error) *carried {
	c := &carried{Subject: e.Subject}
	c.Code, c.Type, c.When, c.Repair = e.Mode.Code, e.Mode.Type, e.Mode.When, e.Mode.Repair
	if e.Cause == nil {
		return c
	}
	c.Said = e.Said()
	var declared *failure.Error
	if errors.As(e.Cause, &declared) {
		c.Holds = carry(declared)
	}
	return c
}

func (c *carried) failure() *failure.Error {
	e := &failure.Error{Subject: c.Subject}
	e.Mode.Code, e.Mode.Type, e.Mode.When, e.Mode.Repair = c.Code, c.Type, c.When, c.Repair
	if c.Said != "" {
		cause := said{text: c.Said}
		if c.Holds != nil {
			cause.holds = c.Holds.failure()
		}
		e.Cause = cause
	}
	return e
}

// value: the cause of a failure that crossed: its words, and the failure it held.
type said struct {
	text  string
	holds *failure.Error
}

func (s said) Error() string { return s.text }

func (s said) Unwrap() error {
	if s.holds == nil {
		return nil
	}
	return s.holds
}

// invariant: one connection answers one call. The call is found among the handlers by its name, asked with the word
// when it was given, and answered as lines: each document of a watch, then the answer or the failure. A watch or a
// follow ends when its reader goes: the end of what the connection reads after the call ends it, so no watch outlives
// the one who asked it. Any other call keeps the context it is handed, which may outlive its answer: a keep-awake
// holds a Mac in it until the engine ends.
func Serve(ctx context.Context, conn io.ReadWriter, handlers []call.Handler) error {
	var in asked
	if err := json.NewDecoder(conn).Decode(&in); err != nil {
		return err
	}
	var handler call.Handler
	for _, listed := range handlers {
		if listed.Meta().Name == in.Call {
			handler = listed
		}
	}
	if handler == nil {
		return send(conn, answered{Failure: carry(call.Unknown.Of(in.Call))})
	}
	if meta := handler.Meta(); meta.Watch || meta.Follows {
		var gone context.CancelFunc
		ctx, gone = context.WithCancel(ctx)
		defer gone()
		go func() {
			_, _ = io.Copy(io.Discard, conn)
			gone()
		}()
	}
	switch {
	case in.Named:
		ctx = confirmation.Named(ctx)
	case in.Confirmed:
		ctx = confirmation.Given(ctx)
	}
	if in.Typed != "" {
		ctx = confirmation.Typed(ctx, in.Typed)
	}
	if in.Planned {
		ctx = call.Planning(ctx)
	}
	out, err := invoke(ctx, handler, in.Input, func(document any) {
		if raw, err := json.Marshal(document); err == nil {
			_ = send(conn, answered{Each: raw})
		}
	})
	if err != nil {
		return send(conn, answered{Failure: carry(failure.From(err))})
	}
	raw, err := json.Marshal(out)
	if err != nil {
		return send(conn, answered{Failure: carry(failure.From(err))})
	}
	return send(conn, answered{Answer: raw})
}

var Broke = failure.Mode{
	Code:   "command.call-broke",
	Type:   failure.Failed,
	When:   "Spwn broke while it answered the call, and stays open",
	Repair: "run it again; the log of Spwn records each time it broke",
}

// invariant: the one place a call that panics is caught, for every call the engine serves: the panic is answered as
// `Broke`, naming the call and never what the panic held, which may be a secret, and the process serves on. A
// goroutine the call started itself is not caught here.
func invoke(ctx context.Context, handler call.Handler, in json.RawMessage, each func(document any)) (out any, err error) {
	defer func() {
		if recover() != nil {
			out, err = nil, Broke.Of(handler.Meta().Name)
		}
	}()
	return handler.Invoke(ctx, in, each)
}

// value: one line of the wire, a document and its end.
func send(w io.Writer, line any) error {
	raw, err := json.Marshal(line)
	if err != nil {
		return err
	}
	_, err = w.Write(append(raw, '\n'))
	return err
}

// value: a call answered by a program in another process, reached through what `dial` opens: the same declaration,
// and documents of the same types, so that it is drawn as a call answered here is.
func Remote(meta call.Meta, dial func() (io.ReadWriteCloser, error)) call.Handler {
	return remote{meta: meta, dial: dial}
}

type remote struct {
	meta call.Meta
	dial func() (io.ReadWriteCloser, error)
}

func (r remote) Meta() call.Meta { return r.meta }

func (r remote) Invoke(ctx context.Context, in json.RawMessage, each func(document any)) (any, error) {
	conn, err := r.dial()
	if err != nil {
		return nil, Lost.Because(r.meta.Name, err)
	}
	defer conn.Close()
	done := make(chan struct{})
	defer close(done)
	go func() {
		select {
		case <-ctx.Done():
			_ = conn.Close()
		case <-done:
		}
	}()
	planned := call.IsPlanning(ctx)
	if err := send(conn, asked{Call: r.meta.Name, Input: in, Confirmed: confirmation.IsGiven(ctx), Named: confirmation.IsNamed(ctx), Typed: confirmation.TypedOf(ctx), Planned: planned}); err != nil {
		return nil, Lost.Because(r.meta.Name, err)
	}
	decoder := json.NewDecoder(conn)
	for {
		var line answered
		if err := decoder.Decode(&line); err != nil {
			if ctx.Err() != nil {
				return nil, nil
			}
			return nil, Lost.Because(r.meta.Name, err)
		}
		switch {
		case line.Failure != nil:
			return nil, line.Failure.failure()
		case line.Answer != nil && planned:
			var plan call.Plan
			if err := json.Unmarshal(line.Answer, &plan); err != nil {
				return nil, Lost.Because(r.meta.Name, err)
			}
			return plan, nil
		case line.Answer != nil:
			return r.typed(line.Answer)
		case line.Each != nil && each != nil:
			document, err := r.typed(line.Each)
			if err != nil {
				return nil, err
			}
			each(document)
		}
	}
}

// invariant: a document that crossed is read back into the type the call declares it answers, so that what is drawn
// and what `--json` writes are the same as for a call answered in this process.
func (r remote) typed(raw json.RawMessage) (any, error) {
	if r.meta.Answers == nil {
		return raw, nil
	}
	document := reflect.New(r.meta.Answers)
	if err := json.Unmarshal(raw, document.Interface()); err != nil {
		return nil, Lost.Because(r.meta.Name, err)
	}
	return document.Elem().Interface(), nil
}
