package skeleton

import (
	"fmt"
	"io/fs"
	"maps"
	"path"
	"regexp"
	"slices"
	"strings"
)

// value: where an input is written on the command line, the kinds of value one takes, and what a name is.
var (
	inputPlaces = []string{"argument", "option", "switch"}
	inputKinds  = []string{"text", "number", "size", "duration", "time", "path", "url", "json"}
	inputName   = regexp.MustCompile(`^[a-z][a-z0-9-]*$`)
)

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

// value: the nouns a name can be of: each one whose list a brick declares, or an extension gives or owes.
func (t Tree) listedNouns() map[string]bool {
	nouns := map[string]bool{}
	note := func(name string) {
		if noun, verb, _ := strings.Cut(name, "."); verb == "list" {
			nouns[noun] = true
		}
	}
	for name := range t.declaredCalls() {
		note(name)
	}
	for _, brickPath := range t.extensions() {
		for _, c := range t.Bricks[brickPath].Extension.Commands {
			note(c.Call)
		}
	}
	return nouns
}

// value: what a call takes, as the unit that owns it declares it.
func (t Tree) InputsOf(name string) []Input {
	owner := t.Bricks[t.OwnerOf(name)]
	if m := owner.Extension; m != nil {
		for _, c := range m.Commands {
			if c.Call == name {
				return c.Inputs
			}
		}
		return nil
	}
	return owner.Publishes.Inputs[name]
}

// value: what is wrong with the inputs of one call, each fault in words that follow the name of the call. An input
// may be owed only by a call that is written.
func inputFaults(inputs []Input, nouns map[string]bool, isWritten bool) []string {
	var faults []string
	seen := map[string]bool{}
	optional, many := false, false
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
	}
	return faults
}

// invariant: every call says what it takes, in the declaration of the unit that owns it: a brick holds one entry per
// call under `inputs`, an extension says it in the entry of the command, and a command that is no call says it
// itself. An input is an argument, an option or a switch; it holds a name of a noun the program lists, a value of a
// closed kind or one word among a few; and it is never an option a mark offers.
func (t Tree) shaped() []string {
	var v []string
	nouns := t.listedNouns()
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		if m := brick.Extension; m != nil {
			for _, c := range m.Commands {
				for _, fault := range inputFaults(c.Inputs, nouns, m.Status == "living" && !c.Owed) {
					v = append(v, fmt.Sprintf("%s/extension.yaml: %s %s", brickPath, c.Call, fault))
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

// value: what a call takes as a person types it, each input between backquotes: an argument between angle brackets,
// an option with what it holds, what is not required between square brackets.
func usage(inputs []Input) string {
	said := make([]string, len(inputs))
	for i, in := range inputs {
		holds := in.Of + in.Takes
		if len(in.Among) > 0 {
			holds = strings.Join(in.Among, ", ")
		}
		typed := "--" + in.Name
		switch in.As {
		case "argument":
			typed = "<" + in.Name + ">"
		case "option":
			typed += " <" + holds + ">"
		}
		if in.Many {
			typed += "..."
		}
		if !in.Required {
			typed = "[" + typed + "]"
		}
		said[i] = "`" + typed + "`"
		if in.Owed {
			said[i] += " (owed)"
		}
	}
	return strings.Join(said, " ")
}

// value: a folder of one of the four roots the system gives a program for its configuration, its data, its state
// and its cache, with the name under it; and the one brick whose code names the leaf.
var rootedPath = regexp.MustCompile(`(?:\.config|\.local/share|\.local/state|\.cache)/([A-Za-z0-9_.-]+)`)

const leafOwner = kernel + "/configuration"

// invariant: the program keeps its files under one leaf. The product names it once, it is not the name of the
// program, under which the release it replaces keeps its own, and no code names another folder of the roots the
// system gives; the leaf itself is written by the one brick that reads how the program runs.
func (t Tree) beside() []string {
	var v []string
	leaf := t.Product.Leaf
	switch {
	case !inputName.MatchString(leaf):
		v = append(v, "product.yaml: names no leaf: the one folder name the program keeps its files under, in lowercase letters, digits and dashes")
	case leaf == t.Product.Program:
		v = append(v, fmt.Sprintf("product.yaml: the leaf is `%s`, the name of the program: the release this tree replaces keeps its files under that name, and the two share no path", leaf))
	}
	for _, file := range t.zoneFiles(isGo) {
		if t.proof(file) || len(t.Zones[t.zoneOf(file)].Kinds) > 0 {
			continue
		}
		raw, _ := fs.ReadFile(t.FS, file)
		for _, rooted := range rootedPath.FindAllStringSubmatch(string(raw), -1) {
			if rooted[1] != leaf {
				v = append(v, fmt.Sprintf("%s: names the folder %s: the program keeps its files under the one leaf `%s`, and under nothing else of the roots the system gives it", file, rooted[0], leaf))
			}
		}
		if leaf != "" && strings.Contains(string(raw), `"`+leaf) && !strings.HasPrefix(file, leafOwner+"/") {
			v = append(v, fmt.Sprintf("%s: writes the leaf `%s`: one constant of %s says it, and every path is built from that", file, leaf, leafOwner))
		}
	}
	return v
}

var recordName = regexp.MustCompile(`^[a-z][a-z0-9-]*\.[a-z][a-z0-9-]*$`)

// invariant: a kept record has one owner. What only the owner can redo is kept in the memory of the engine under a
// name one brick declares; a brick of the engine or of a space keeps one, a primitive stands alone and keeps none,
// and an extension keeps a history, never a record.
func (t Tree) recorded() []string {
	var v []string
	owner := map[string]string{}
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		declaration := brickPath + "/" + brick.Declaration()
		for _, record := range brick.Publishes.Records {
			switch other, taken := owner[record]; {
			case !recordName.MatchString(record):
				v = append(v, fmt.Sprintf("%s: keeps the record %q, which is not named `<noun>.<store>`", declaration, record))
			case taken:
				v = append(v, fmt.Sprintf("%s: keeps the record %s, which %s keeps already: a record has one owner", declaration, record, other))
			case brick.Zone != engineZone && t.Zones[brick.Zone].Space == "":
				v = append(v, fmt.Sprintf("%s: keeps the record %s: a record is kept by a brick of the engine or of a space, and by nothing that stands alone", declaration, record))
			}
			owner[record] = brickPath
		}
	}
	return v
}
