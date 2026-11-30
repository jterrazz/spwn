package skeleton

import (
	"fmt"
	"maps"
	"path"
	"slices"
	"strings"
)

var ruleL04 = Rule{ID: "L-04", Name: "every call says what it takes", Protects: "the options of a command and the fields of the desktop app are derived from one declaration: each call a brick declares has its inputs written, an extension says them in the entry of its command and a command that is no call says its own; an input is an argument, an option or a switch, holds a name of a noun the program lists, a value of a closed kind or one word among a few, and is never an option a mark offers", Check: Tree.shaped}

var inputPlaces = []string{"argument", "option", "switch"}

var inputKinds = []string{"text", "number", "size", "duration", "time", "path", "url", "json", "secret"}

var // value: what a text is held to, of a closed list; the last says no grammar is written yet, and only shrinks.
inputGrammars = []string{"name", "address", "command", "words", freeGrammar}

var // value: the inputs whose name says their grammar: a text called so is never free.
grammarOfName = map[string]string{"name": "name", "new-name": "name", "address": "address", "host": "address", "command": "command"}

const freeGrammar = "free"

// value: the options no call declares as an input: the ones a mark offers and the ones every command takes.
func machineryOptions() []string {
	var reserved []string
	for _, offer := range offeredBy {
		reserved = append(reserved, strings.TrimPrefix(offer.option, "--"))
	}
	for _, option := range everywhere {
		reserved = append(reserved, strings.TrimPrefix(option, "--"))
	}
	return reserved
}

// value: what is wrong with the inputs of one call, each fault in words that follow the name of the call. An input
// may be owed only by a call that is written.
func inputFaults(inputs []Input, nouns map[string]bool, isWritten bool) []string {
	var faults []string
	seen := map[string]bool{}
	optional, many := false, false
	subject := ""
	reserved := machineryOptions()
	for _, in := range inputs {
		holds := 0
		for _, said := range []bool{in.Of != "", in.Takes != "", len(in.Among) > 0} {
			if said {
				holds++
			}
		}
		switch {
		case !inputName.MatchString(in.Name):
			faults = append(faults, fmt.Sprintf("takes an input named %q: a name is lowercase letters, digits and dashes", in.Name))
			continue
		case seen[in.Name]:
			faults = append(faults, fmt.Sprintf("takes `%s` twice", in.Name))
		case !slices.Contains(inputPlaces, in.As):
			faults = append(faults, fmt.Sprintf("does not say where `%s` is written: one of %v", in.Name, inputPlaces))
		case in.As != "argument" && slices.Contains(reserved, in.Name):
			faults = append(faults, fmt.Sprintf("declares `--%s`, which a mark of the call offers or every command takes: no call declares it as an input", in.Name))
		case in.As == "switch" && (holds > 0 || in.Required || in.Many):
			faults = append(faults, fmt.Sprintf("says the switch `%s` holds a value, is required or is given many times: a switch is there or it is not", in.Name))
		case in.As != "switch" && holds != 1:
			faults = append(faults, fmt.Sprintf("does not say what `%s` holds: exactly one of `of`, a noun whose list answers the name, `takes`, one of %v, and `among`, the words it may be", in.Name, inputKinds))
		case in.Takes != "" && !slices.Contains(inputKinds, in.Takes):
			faults = append(faults, fmt.Sprintf("says `%s` takes %q, which is none of %v", in.Name, in.Takes, inputKinds))
		case in.Of != "" && !nouns[in.Of]:
			faults = append(faults, fmt.Sprintf("says `%s` is a name of `%s`, and nothing declares the call %s.list that answers the names", in.Name, in.Of, in.Of))
		case in.As == "argument" && many:
			faults = append(faults, fmt.Sprintf("places the argument `%s` after one given many times: only the last argument is", in.Name))
		case in.As == "argument" && in.Required && optional:
			faults = append(faults, fmt.Sprintf("requires the argument `%s` after one it does not require", in.Name))
		case in.Owed && !isWritten:
			faults = append(faults, fmt.Sprintf("owes the input `%s`, and the call itself is not written: `owed` is what a living call does not read yet", in.Name))
		}
		seen[in.Name] = true
		if in.As == "argument" {
			optional = optional || !in.Required
			many = many || in.Many
		}
		switch {
		case in.Subject && in.Of == "":
			faults = append(faults, fmt.Sprintf("says `%s` is what it acts on, and it is no name of a noun the program lists", in.Name))
		case in.Subject && subject != "":
			faults = append(faults, fmt.Sprintf("says it acts on `%s` and on `%s`: a call acts on one thing", subject, in.Name))
		case in.Takes == "json" && !recordName.MatchString(in.Shape):
			faults = append(faults, fmt.Sprintf("says `%s` takes json and does not name its shape: `shape` is the document it is, `<noun>.<document>`", in.Name))
		case in.Takes != "json" && in.Shape != "":
			faults = append(faults, fmt.Sprintf("gives `%s` a shape, and it takes no json", in.Name))
		case in.Takes == "secret" && (in.As != "option" || in.Default != ""):
			faults = append(faults, fmt.Sprintf("takes the secret `%s` as a word of the command or with a default: a secret is an option, asked for and never shown", in.Name))
		case in.Default != "" && (in.Required || in.As == "switch"):
			faults = append(faults, fmt.Sprintf("gives a default to `%s`, which it requires or which holds nothing", in.Name))
		case in.Default != "" && len(in.Among) > 0 && !slices.Contains(in.Among, in.Default):
			faults = append(faults, fmt.Sprintf("gives `%s` the default %q, which is none of the words it may be", in.Name, in.Default))
		}
		switch owed := grammarOfName[in.Name]; {
		case in.Takes != "text" && in.Grammar != "":
			faults = append(faults, fmt.Sprintf("gives `%s` a grammar, and it takes no text", in.Name))
		case in.Takes != "text":
		case in.Grammar == "":
			faults = append(faults, fmt.Sprintf("says `%s` takes text and not what the text is held to: `grammar` is one of %v", in.Name, inputGrammars))
		case !slices.Contains(inputGrammars, in.Grammar):
			faults = append(faults, fmt.Sprintf("holds `%s` to the grammar %q, which is none of %v", in.Name, in.Grammar, inputGrammars))
		case owed != "" && in.Grammar != owed:
			faults = append(faults, fmt.Sprintf("holds `%s` to the grammar %s: an input of that name is held to `%s`", in.Name, in.Grammar, owed))
		}
		if in.Subject && subject == "" {
			subject = in.Name
		}
		for _, other := range in.Without {
			if other == in.Name || in.As == "argument" || !slices.ContainsFunc(inputs, func(o Input) bool { return o.Name == other && o.As != "argument" }) {
				faults = append(faults, fmt.Sprintf("says `%s` is never given with `%s`, which is no other option of the call", in.Name, other))
			}
		}
	}
	return faults
}

// value: what is wrong between a call that asks a name typed and what it takes: the name typed is the one of what the
// call acts on, so a call that takes a name of a noun says which one it acts on.
func namedFault(inputs []Input) string {
	named := slices.ContainsFunc(inputs, func(in Input) bool { return in.Of != "" })
	if named && !slices.ContainsFunc(inputs, func(in Input) bool { return in.Subject }) {
		return "asks a name typed before it runs, and does not say which input it is: one input is marked `subject`"
	}
	return ""
}

// invariant: every call says what it takes, in the declaration of the unit that owns it: a brick holds one entry per
// call under `inputs`, an extension says it in the entry of the command, and a command that is no call says it
// itself. An input is an argument, an option or a switch; it holds a name of a noun the program lists, a value of a
// closed kind or one word among a few; and it is never an option a mark offers.
func (t Tree) shaped() []string {
	var v []string
	nouns := t.listedNouns()
	failures := map[string]string{}
	for _, failure := range t.declaredSentences().failures {
		failures[failure.code] = failure.unit
	}
	named := t.namedErrors()
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		if m := brick.Extension; m != nil {
			for _, c := range m.Commands {
				for _, fault := range inputFaults(c.Inputs, nouns, m.Status == "living" && !c.Owed) {
					v = append(v, fmt.Sprintf("%s/extension.yaml: %s %s", brickPath, c.Call, fault))
				}
				for _, code := range c.refused() {
					if failures[code] == "" && !slices.Contains(named[c.Call], code) {
						v = append(v, fmt.Sprintf("%s/extension.yaml: says %s refuses with %s, which is no failure a unit declares", brickPath, c.Call, code))
					}
				}
			}
			continue
		}
		declaration := brickPath + "/" + brick.Declaration()
		p := brick.Publishes
		all := slices.Concat(p.Calls, p.Owed)
		for _, name := range all {
			inputs, said := p.Inputs[name]
			if !said {
				v = append(v, fmt.Sprintf("%s: declares %s and not what it takes: `inputs` holds one entry per call, empty for a call that takes nothing", declaration, name))
				continue
			}
			for _, fault := range inputFaults(inputs, nouns, brick.Status == "living" && slices.Contains(p.Calls, name)) {
				v = append(v, fmt.Sprintf("%s: %s %s", declaration, name, fault))
			}
		}
		for _, name := range slices.Sorted(maps.Keys(p.Inputs)) {
			if !slices.Contains(all, name) {
				v = append(v, fmt.Sprintf("%s: says what %s takes, and does not declare it", declaration, name))
			}
		}
		for _, name := range p.Names {
			if fault := namedFault(p.Inputs[name]); fault != "" {
				v = append(v, fmt.Sprintf("%s: %s %s", declaration, name, fault))
			}
		}
		for _, name := range slices.Sorted(maps.Keys(p.Refuses)) {
			if !slices.Contains(all, name) {
				v = append(v, fmt.Sprintf("%s: says what %s refuses with, and does not declare it", declaration, name))
			}
			for _, code := range p.Refuses[name] {
				if failures[code] == "" && !slices.Contains(named[name], code) {
					v = append(v, fmt.Sprintf("%s: says %s refuses with %s, which is no failure a unit declares", declaration, name, code))
				}
			}
		}
	}
	file := path.Join(t.face(), commandsFile)
	line := t.commandLine()
	for _, command := range line.Commands {
		if line.callOf(command) != "" && len(command.Inputs) > 0 {
			v = append(v, fmt.Sprintf("%s: `%s` says what it takes, and it is a call: what a command takes is what its call takes, said by the brick that declares it", file, command.Name))
			continue
		}
		for _, fault := range inputFaults(command.Inputs, nouns, false) {
			v = append(v, fmt.Sprintf("%s: `%s` %s", file, command.Name, fault))
		}
	}
	return v
}
