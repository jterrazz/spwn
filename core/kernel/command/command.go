package command

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"strings"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
)

// value: the commands of one program, derived from the calls it lists:
// `<program> <brick> <verb> <arguments> [--flag value] [--json] [--help]`.
type Program struct {
	Name  string
	Calls []call.Handler
	Out   io.Writer
	Err   io.Writer
}

var (
	Unknown = failure.Mode{
		Code:   "command.unknown",
		Type:   failure.NotFound,
		When:   "no call of this program has that name",
		Repair: "run the program with no argument to list every command",
	}
	BadUsage = failure.Mode{
		Code:   "command.bad-usage",
		Type:   failure.Refused,
		When:   "the words given are not the inputs the command reads",
		Repair: "run the command with --help to read its inputs",
	}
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

// value: where a person reads what a call answered: the command that answers it again, and the page that shows it,
// when one does. A command is cited with no page.
type Citation struct {
	Command string `json:"command"`
	Page    string `json:"page,omitempty"`
}

// invariant: `--json` answers one envelope: the document the call answered under `data`, then `citation`, which is
// null until a citation is printed. Both keys are always written, so a reader of the wire meets the same two keys
// the day one comes.
type envelope struct {
	Data     any       `json:"data"`
	Citation *Citation `json:"citation"`
}

// invariant: a failure is told by its sentence, then what it is about, then its repair: a person never reads a code,
// which `--json` alone carries.
func told(e *failure.Error) string {
	return sentence(e) + "\n  repair: " + e.Mode.Repair + "\n"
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

func (p Program) Run(ctx context.Context, args []string) failure.Exit {
	words, flags, complete := parse(args)
	_, asJSON := flags["json"]
	delete(flags, "json")
	err := error(BadUsage.Of(strings.Join(args, " ")))
	if complete {
		err = p.answer(ctx, words, flags, asJSON)
	}
	if err == nil {
		return failure.ExitOK
	}
	e := failure.From(err)
	if asJSON {
		writeJSON(p.Out, failed(e))
	} else {
		fmt.Fprint(p.Err, told(e))
	}
	return e.Mode.Type.Exit()
}

// value: the one document a failure is under `--json`: its code, its type, what it is about, its sentence, its
// repair, and its cause when it has one.
func failed(e *failure.Error) errorDocument {
	var document errorDocument
	document.Error.Code, document.Error.Type, document.Error.Subject = e.Mode.Code, e.Mode.Type, e.Subject
	document.Error.When, document.Error.Repair = e.Mode.When, e.Mode.Repair
	if e.Cause != nil {
		document.Error.Cause = e.Cause.Error()
	}
	return document
}

func (p Program) answer(ctx context.Context, words []string, flags map[string]string, asJSON bool) error {
	_, help := flags["help"]
	_, yes := flags["yes"]
	delete(flags, "help")
	delete(flags, "yes")
	if len(words) == 0 {
		fmt.Fprint(p.Out, p.index())
		return nil
	}
	handler, found := p.lookup(words)
	if !found {
		return Unknown.Of(strings.Join(words, " "))
	}
	meta := handler.Meta()
	if help {
		fmt.Fprint(p.Out, Help(p.Name, meta))
		return nil
	}
	in, err := input(p.Name, meta, words[2:], flags)
	if err != nil {
		return err
	}
	if yes {
		ctx = confirmation.Given(ctx)
	}
	write := func(document any) {
		if asJSON {
			writeJSON(p.Out, envelope{Data: document})
		} else {
			fmt.Fprint(p.Out, text(document))
		}
	}
	// invariant: a watch prints its whole document each time it changes, one JSON line each with `--json`, a blank
	// line between two as text.
	seen := 0
	out, err := handler.Invoke(ctx, in, func(document any) {
		if seen++; seen > 1 && !asJSON {
			fmt.Fprintln(p.Out)
		}
		write(document)
	})
	if err != nil {
		return err
	}
	if !meta.Watch {
		write(out)
	}
	return nil
}

func (p Program) lookup(words []string) (call.Handler, bool) {
	if len(words) < 2 {
		return nil, false
	}
	for _, handler := range p.Calls {
		if handler.Meta().Name == words[0]+"."+words[1] {
			return handler, true
		}
	}
	return nil, false
}

// invariant: a word that opens with `--` is a flag; `--json`, `--help` and `--yes` take no value, every other flag
// takes the next word or what follows `=`, and is incomplete without one.
func parse(args []string) (words []string, flags map[string]string, complete bool) {
	flags, complete = map[string]string{}, true
	for i := 0; i < len(args); i++ {
		name, isFlag := strings.CutPrefix(args[i], "--")
		if !isFlag {
			words = append(words, args[i])
			continue
		}
		name, value, inline := strings.Cut(name, "=")
		if !inline && name != "json" && name != "help" && name != "yes" {
			if i+1 == len(args) {
				complete = false
				continue
			}
			i++
			value = args[i]
		}
		flags[name] = value
	}
	return words, flags, complete
}

func input(program string, meta call.Meta, arguments []string, flags map[string]string) (json.RawMessage, error) {
	document := map[string]string{}
	for _, in := range meta.Inputs {
		switch {
		case !in.Argument:
			if value, given := flags[in.Name]; given {
				document[in.Name] = value
				delete(flags, in.Name)
			}
		case len(arguments) > 0:
			document[in.Name], arguments = arguments[0], arguments[1:]
		default:
			return nil, BadUsage.Of(Usage(program, meta))
		}
	}
	if len(arguments) > 0 || len(flags) > 0 {
		return nil, BadUsage.Of(Usage(program, meta))
	}
	return json.Marshal(document)
}

func Usage(program string, meta call.Meta) string {
	usage := program + " " + meta.Brick() + " " + meta.Verb()
	for _, in := range meta.Inputs {
		if in.Argument {
			usage += " <" + in.Name + ">"
		}
	}
	for _, in := range meta.Inputs {
		if !in.Argument {
			usage += " [--" + in.Name + " <" + in.Name + ">]"
		}
	}
	if meta.Confirms {
		usage += " [--yes]"
	}
	return usage + " [--json]"
}

func Help(program string, meta call.Meta) string {
	var b strings.Builder
	fmt.Fprintf(&b, "%s\n\n%s\n\nInputs\n", Usage(program, meta), meta.Summary)
	for _, in := range meta.Inputs {
		name := "<" + in.Name + ">"
		if !in.Argument {
			name = "--" + in.Name
		}
		fmt.Fprintf(&b, "  %s: %s\n", name, in.Help)
	}
	if meta.Confirms {
		b.WriteString("  --yes: confirm what the call destroys; without it the call lists the loss and stops\n")
	}
	if meta.Watch {
		b.WriteString("\nIt keeps answering: the whole document again each time it changes, until it is interrupted.\n")
	}
	fmt.Fprintf(&b, "\nExample\n  %s %s\n\nErrors\n", program, meta.Example)
	for _, mode := range meta.Errors {
		fmt.Fprintf(&b, "  %s (%s, exit %d): %s\n    repair: %s\n", mode.Code, mode.Type, mode.Type.Exit(), mode.When, mode.Repair)
	}
	return b.String()
}

func (p Program) index() string {
	var b strings.Builder
	fmt.Fprintf(&b, "%s <brick> <verb> <inputs> [--json] [--help]\n\n", p.Name)
	for _, handler := range p.Calls {
		meta := handler.Meta()
		fmt.Fprintf(&b, "  %s %s: %s\n", meta.Brick(), meta.Verb(), meta.Summary)
	}
	return b.String()
}

func writeJSON(w io.Writer, document any) {
	encoder := json.NewEncoder(w)
	encoder.SetEscapeHTML(false)
	_ = encoder.Encode(document)
}
