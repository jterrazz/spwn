package command

import (
	"context"
	"encoding/json"
	"fmt"
	"slices"
	"strings"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
)

// value: the commands of one program, derived from the calls it lists:
// `<program> <brick> <verb> <arguments> [--flag value] [--json] [--help]`. A face asks `Answer` and is handed what
// to draw; the program writes nothing.
type Program struct {
	Name  string
	Calls []call.Handler
	// value: the commands whose call has another name, by their words: `reset` is `memory.reset`.
	Excepted map[string]string
}

// value: one answer of a command: the document a call answered, under the name of that call; or the words of the
// machinery itself, the help of a command or the list of every command, which no call answers.
type Answer struct {
	Call     string
	Document any
	Words    string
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

// invariant: a program answers what its words ask and writes nothing: each document a call answers is handed to
// `each`, a watch once per change, and a failure is returned. What draws an answer, for a person, a pipe or as data,
// is the face that asked.
func (p Program) Answer(ctx context.Context, args []string, each func(Answer)) error {
	words, flags, complete := parse(args, p.switches())
	if !complete {
		return BadUsage.Of(strings.Join(args, " "))
	}
	_, help := flags["help"]
	_, yes := flags["yes"]
	_, plan := flags["plan"]
	confirmed, named := flags["confirm"]
	typed := last(confirmed)
	delete(flags, "help")
	delete(flags, "yes")
	delete(flags, "plan")
	delete(flags, "confirm")
	if len(words) == 0 {
		each(Answer{Words: p.index()})
		return nil
	}
	handler, reached, found := p.lookup(words)
	if !found {
		return Unknown.Of(strings.Join(words, " "))
	}
	meta := handler.Meta()
	if help {
		each(Answer{Words: Help(p.Name, meta)})
		return nil
	}
	in, document, err := input(p.Name, meta, words[reached:], flags)
	if err != nil {
		return err
	}
	erases := meta.Erases != "" && document[meta.Erases] == "true"
	naming := meta.Names != "" || meta.Worded(in) || erases
	if plan && !meta.Plans || yes && naming || named && !naming {
		return BadUsage.Of(Usage(p.Name, meta))
	}
	if ctx, err = worded(ctx, meta, in, word{yes: yes, typed: typed, named: named}); err != nil {
		return err
	}
	if plan {
		ctx = call.Planning(ctx)
	}
	out, err := handler.Invoke(ctx, in, func(document any) { each(Answer{Call: meta.Name, Document: document}) })
	if err != nil {
		return err
	}
	if plan || !meta.Watch && !meta.Follows {
		each(Answer{Call: meta.Name, Document: out})
	}
	return nil
}

// value: the input whose value is typed again after `--confirm`: the argument a named call destroys, or the machine a
// call acts on once its erasing switch is given, as `--on` wrote it.
func confirmedBy(meta call.Meta, erases bool) string {
	if !erases {
		return meta.Names
	}
	for _, in := range meta.Inputs {
		if in.On {
			return in.Name
		}
	}
	return On
}

// value: the flags that hold no value: the three of the machinery, and every switch a call of the program takes, by
// its name and by its letter, kept as `-<letter>`.
// invariant: a name or a letter is a switch for every command once one call takes it as one, so the words are parsed
// alike before the command they name is known.
func (p Program) switches() map[string]bool {
	switches := map[string]bool{"help": true, "yes": true, "plan": true}
	for _, handler := range p.Calls {
		for _, in := range handler.Meta().Inputs {
			if in.Switch {
				switches[in.Name] = true
				if in.Short != "" {
					switches["-"+in.Short] = true
				}
			}
		}
	}
	return switches
}

// invariant: a proof with no face reads of a command what a face is handed, and no drawing: each answer, the words of
// the machinery as they are or the document of a call as JSON, one a line; then the failure as its error says it, by
// its code, its subject and its cause, with the status of its type.
func (p Program) Told(ctx context.Context, args []string) (exit failure.Exit, answered, refused string) {
	var b strings.Builder
	documents := json.NewEncoder(&b)
	documents.SetEscapeHTML(false)
	err := p.Answer(ctx, args, func(a Answer) {
		if a.Call == "" {
			b.WriteString(a.Words)
			return
		}
		_ = documents.Encode(a.Document)
	})
	if err == nil {
		return failure.ExitOK, b.String(), ""
	}
	e := failure.From(err)
	return e.Mode.Type.Exit(), b.String(), e.Error()
}

// value: the name of the call the words of a command reach, by the lookup an answer takes, and whether one does; it
// reads no input and answers nothing.
func (p Program) Named(args []string) (string, bool) {
	words, _, _ := parse(args, p.switches())
	if len(words) == 0 {
		return "", false
	}
	handler, _, found := p.lookup(words)
	if !found {
		return "", false
	}
	return handler.Meta().Name, true
}

// value: whether the words name a call that acts on a machine, so reads `--on`, and whether they already give it.
func (p Program) On(args []string) (acts, given bool) {
	words, flags, _ := parse(args, p.switches())
	if len(words) == 0 {
		return false, false
	}
	handler, _, found := p.lookup(words)
	if !found {
		return false, false
	}
	_, given = flags[On]
	return slices.ContainsFunc(handler.Meta().Inputs, func(in call.Input) bool { return in.On }), given
}

// value: the noun of the calls a word that stands alone is: `status` is `engine.status`.
const own = "engine"

// invariant: the longest command wins. Two words the exceptions name are the call they give them, and no other; else
// two words name the call `<noun>.<verb>`; else one word the exceptions name is the call they give it, and no other;
// else a word that stands alone, or one whose next word names no call with it, is a call of the engine. It answers
// how many words named the call.
func (p Program) lookup(words []string) (call.Handler, int, bool) {
	find := func(name string) (call.Handler, bool) {
		for _, handler := range p.Calls {
			if handler.Meta().Name == name {
				return handler, true
			}
		}
		return nil, false
	}
	excepted := func(named int) (call.Handler, int, bool, bool) {
		name, given := p.Excepted[strings.Join(words[:named], " ")]
		if !given {
			return nil, 0, false, false
		}
		handler, found := find(name)
		return handler, named, found, true
	}
	if len(words) >= 2 {
		if handler, named, found, given := excepted(2); given {
			return handler, named, found
		}
		if handler, found := find(words[0] + "." + words[1]); found {
			return handler, 2, true
		}
	}
	if handler, named, found, given := excepted(1); given {
		return handler, named, found
	}
	if handler, found := find(own + "." + words[0]); found {
		return handler, 1, true
	}
	return nil, 0, false
}

// invariant: a word that opens with `--` is a flag; a switch takes no value, every other flag takes the next word or
// what follows `=`, and is incomplete without one. A dash and one small letter is a flag by its letter, kept as
// `-<letter>`, and takes the next word unless it is the letter of a switch. `--json` is the face's, which takes it
// out first. A flag given again adds its value after the ones before. A lone `--` ends the flags: every word after it
// is a word, one that opens with a dash included.
func parse(args []string, switches map[string]bool) (words []string, flags map[string][]string, complete bool) {
	flags, complete = map[string][]string{}, true
	for i := 0; i < len(args); i++ {
		if args[i] == "--" {
			return append(words, args[i+1:]...), flags, complete
		}
		name, isFlag := strings.CutPrefix(args[i], "--")
		if letter, isShort := strings.CutPrefix(args[i], "-"); !isFlag && isShort && len(letter) == 1 && letter[0] >= 'a' && letter[0] <= 'z' {
			name, isFlag = args[i], true
		}
		if !isFlag {
			words = append(words, args[i])
			continue
		}
		name, value, inline := strings.Cut(name, "=")
		if !inline && !switches[name] {
			if i+1 == len(args) {
				complete = false
				continue
			}
			i++
			value = args[i]
		}
		flags[name] = append(flags[name], value)
	}
	return words, flags, complete
}

// value: the value a flag given once holds: the last one typed when it was given again.
func last(values []string) string {
	if len(values) == 0 {
		return ""
	}
	return values[len(values)-1]
}

// value: the flag that names the machine a command acts on, `--on <machine>`.
const On = "on"

// invariant: the words left after the command are its arguments in their order; one that may be left out is left out
// only once every word is taken. A flag that holds many values holds each one typed, in its order; any other flag
// given again holds the last. `--on` is read by a call that acts on a machine alone: any other command refuses it, as
// it refuses every flag it does not read, and one that acts on a machine without it is answered for This Mac.
func input(program string, meta call.Meta, arguments []string, flags map[string][]string) (json.RawMessage, map[string]any, error) {
	document := map[string]any{}
	for _, in := range meta.Inputs {
		if in.On {
			if values, given := flags[On]; given {
				document[in.Name] = last(values)
				delete(flags, On)
			}
			continue
		}
		if in.Argument {
			switch {
			case in.Rest && in.Many && len(arguments) > 0:
				document[in.Name], arguments = arguments, nil
			case in.Rest && len(arguments) > 0:
				document[in.Name], arguments = strings.Join(arguments, " "), nil
			case len(arguments) > 0:
				document[in.Name], arguments = arguments[0], arguments[1:]
			case in.Optional:
			default:
				return nil, nil, BadUsage.Of(Usage(program, meta))
			}
			continue
		}
		values, given := flags[in.Name]
		if letter, byLetter := flags["-"+in.Short]; in.Short != "" && byLetter {
			if given {
				return nil, nil, BadUsage.Of(Usage(program, meta))
			}
			values, given = letter, true
			delete(flags, "-"+in.Short)
		}
		if !given {
			continue
		}
		delete(flags, in.Name)
		switch {
		case in.Switch && slices.ContainsFunc(values, func(value string) bool { return value != "" }):
			return nil, nil, BadUsage.Of(Usage(program, meta))
		case in.Switch:
			document[in.Name] = "true"
		case in.Many:
			document[in.Name] = values
		default:
			document[in.Name] = last(values)
		}
	}
	if len(arguments) > 0 || len(flags) > 0 {
		return nil, nil, BadUsage.Of(Usage(program, meta))
	}
	raw, err := json.Marshal(document)
	return raw, document, err
}

// value: an input as it is typed: an argument between angle brackets, the words with three dots after their name, and
// a flag or a switch by its name after two dashes.
func Written(in call.Input) string {
	switch {
	case in.On:
		return "--" + On
	case in.Rest:
		return "<" + in.Name + "...>"
	case in.Argument:
		return "<" + in.Name + ">"
	}
	return "--" + in.Name
}

func Usage(program string, meta call.Meta) string {
	usage := program + " " + meta.Brick() + " " + meta.Verb()
	for _, in := range meta.Inputs {
		switch {
		case in.On:
		case in.Optional:
			usage += " [" + Written(in) + "]"
		case in.Argument:
			usage += " " + Written(in)
		}
	}
	for _, in := range meta.Inputs {
		switch {
		case in.On:
			usage += " [--" + On + " <" + in.Name + ">]"
		case in.Switch && in.Short != "":
			usage += " [--" + in.Name + "|-" + in.Short + "]"
		case in.Switch:
			usage += " [--" + in.Name + "]"
		case !in.Argument && in.Short != "":
			usage += " [--" + in.Name + "|-" + in.Short + " <" + in.Name + ">]"
		case !in.Argument:
			usage += " [--" + in.Name + " <" + in.Name + ">]"
		}
		if in.Many {
			usage += "..."
		}
	}
	if meta.Plans {
		usage += " [--plan]"
	}
	switch {
	case meta.Names != "":
		usage += " [--confirm <" + meta.Names + ">]"
	case meta.Word != "":
		usage += " [--confirm " + meta.Word + "]"
	case meta.Erases != "":
		usage += " [--yes | --" + meta.Erases + " --confirm <" + confirmedBy(meta, true) + ">]"
	case meta.Confirms:
		usage += " [--yes]"
	}
	return usage + " [--json]"
}

func Help(program string, meta call.Meta) string {
	var b strings.Builder
	fmt.Fprintf(&b, "%s\n\n%s\n\nInputs\n", Usage(program, meta), meta.Summary)
	for _, in := range meta.Inputs {
		name := Written(in)
		if in.On {
			name += " <" + in.Name + ">"
		}
		if in.Short != "" {
			name += ", -" + in.Short
		}
		fmt.Fprintf(&b, "  %s: %s\n", name, in.Help)
	}
	if meta.Plans {
		b.WriteString("  --plan: say the steps it would take and the files it would write, and change nothing\n")
	}
	switch {
	case meta.Names != "":
		fmt.Fprintf(&b, "  --confirm: type <%s> again to confirm what the call destroys; without it the call lists the loss and stops\n", meta.Names)
	case meta.When != "":
		fmt.Fprintf(&b, "  --confirm: with --%s %s, type %s again to confirm what it opens; without it the call lists what it opens and stops\n", meta.When, meta.Word, meta.Word)
	case meta.Word != "":
		fmt.Fprintf(&b, "  --confirm: type %s again to confirm what the call destroys; without it the call lists the loss and stops\n", meta.Word)
	case meta.Erases != "":
		fmt.Fprintf(&b, "  --yes: confirm what the call changes; without it the call lists the change and stops\n  --confirm: with --%s, type <%s> again to confirm what it erases there; --yes does not\n", meta.Erases, confirmedBy(meta, true))
	case meta.Confirms:
		b.WriteString("  --yes: confirm what the call destroys; without it the call lists the loss and stops\n")
	}
	if meta.Watch {
		b.WriteString("\nIt keeps answering: the whole document again each time it changes, until it is interrupted.\n")
	}
	if meta.Follows {
		b.WriteString("\nWhen it follows, it keeps answering: each new part as it comes, until it is interrupted.\n")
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
