package data

import (
	"encoding/json"
	"fmt"
	"io"

	"spwn.sh/app/cli/application/gateway"
)

// value: where a person reads what a call answered: the command that answers it again, and the page that shows it,
// when one does. A command is cited with no page.
type Citation struct {
	Command string `json:"command"`
	Page    string `json:"page,omitempty"`
}

// invariant: `--json` answers one envelope: the document the call answered under `data`, then `citation`, which is
// null until a citation is printed, then `machine`, the machine the command line named for a command that acts on
// one, by `--on` or by `use`, null when none was named. The three keys are always written, so a reader of the wire
// meets the same three keys whatever the answer.
type envelope struct {
	Data     any       `json:"data"`
	Citation *Citation `json:"citation"`
	Machine  *string   `json:"machine"`
}

// value: the machine an envelope names: none, null on the wire, when the command line named none.
func named(machine string) *string {
	if machine == "" {
		return nil
	}
	return &machine
}

type errorDocument struct {
	Error struct {
		Code    string `json:"code"`
		Type    string `json:"type"`
		Subject string `json:"subject"`
		When    string `json:"when"`
		Repair  string `json:"repair"`
		Cause   string `json:"cause,omitempty"`
	} `json:"error"`
}

// value: `--json`: every answer is one JSON line on the stream of answers, and a refusal is one document there too.
// The words of the machinery, a help or the list of commands, are no document and are written as they are.
type JSON struct {
	Out io.Writer
}

func (j JSON) Answer(a gateway.Answer) {
	if a.Call == "" {
		fmt.Fprint(j.Out, a.Words)
		return
	}
	writeJSON(j.Out, envelope{Data: a.Document, Machine: named(a.Machine)})
}

func (j JSON) Refuse(r gateway.Refusal) {
	writeJSON(j.Out, failed(r))
}

// value: the one document a refusal is under `--json`: its code, its type, what it is about, its sentence, its
// repair, and its cause when it has one.
func failed(r gateway.Refusal) errorDocument {
	var document errorDocument
	document.Error.Code, document.Error.Type, document.Error.Subject = r.Code, r.Type, r.Subject
	document.Error.When, document.Error.Repair, document.Error.Cause = r.When, r.Repair, r.Cause
	return document
}

func writeJSON(w io.Writer, document any) {
	encoder := json.NewEncoder(w)
	encoder.SetEscapeHTML(false)
	_ = encoder.Encode(document)
}
