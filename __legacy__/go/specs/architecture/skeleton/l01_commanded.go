package skeleton

import (
	"fmt"
	"maps"
	"path"
	"slices"
	"strings"
)

var ruleL01 = Rule{ID: "L-01", Name: "a command is its call, name for name, and a call is commanded", Protects: "the command line and the calls are one list read two ways: `spwn <noun> <verb>` is the call `<noun>.<verb>` a brick declares, another only by an exception of one table that says why, and none only when it says why; a call is the name of a command, is asked beside the command of its own noun, or says who asks it; a command that asks a call of another noun says why, and that never makes the call commanded; what a program runs hides under `internal` and is no call", Check: Tree.commanded}

func wordsOf(name string) string {
	noun, verb, _ := strings.Cut(name, ".")
	if noun == ownNoun {
		return verb
	}
	return noun + " " + verb
}

// invariant: a command is its call, name for name, and a call is commanded. A command of the program is the call its
// words name, one a brick declares; it is another only by an exception that says why, and none only when it says why.
// A call a brick declares is the name of a command, or says who asks it instead.
func (t Tree) commanded() []string {
	var v []string
	file := path.Join(t.face(), commandsFile)
	line := t.commandLine()
	owner := t.declaredCalls()
	is := map[string]string{}
	asked := map[string]bool{}
	seen := map[string]bool{}
	for _, command := range line.Commands {
		noun, _, _ := strings.Cut(command.Name, " ")
		hidden := command.Group == hiddenGroup
		call := line.callOf(command)
		switch {
		case seen[command.Name]:
			v = append(v, fmt.Sprintf("%s: declares `%s` twice", file, command.Name))
		case !slices.Contains(groups, command.Group):
			v = append(v, fmt.Sprintf("%s: `%s` is in the group %q, which is not one of %v", file, command.Name, command.Group, groups))
		case slices.Contains(retiredCommands, command.Name) || slices.Contains(retiredCommands, noun):
			v = append(v, fmt.Sprintf("%s: `%s` is a word the command line no longer says", file, command.Name))
		case (noun == hiddenGroup) != hidden:
			v = append(v, fmt.Sprintf("%s: `%s`: what a program runs and no person types is under the one noun `%s`, in the group of that name", file, command.Name, hiddenGroup))
		case hidden && (call != "" || len(command.Also) > 0 || len(command.Asks) > 0):
			v = append(v, fmt.Sprintf("%s: `%s` asks a call: a hidden command starts a process and is no call of the engine, so it says under `because` what it starts", file, command.Name))
		case call != "" && owner[call] == "":
			v = append(v, fmt.Sprintf("%s: `%s` is the call %s, which no brick declares: declare it, except it with its reason, or say under `because` why it is no call", file, command.Name, call))
		case call != "" && is[call] != "":
			v = append(v, fmt.Sprintf("%s: `%s` and `%s` are both the call %s", file, is[call], command.Name, call))
		}
		seen[command.Name] = true
		if call != "" && is[call] == "" {
			is[call] = command.Name
		}
		own, _, _ := strings.Cut(call, ".")
		for _, name := range command.Also {
			switch other, _, _ := strings.Cut(name, "."); {
			case owner[name] == "":
				v = append(v, fmt.Sprintf("%s: `%s` also asks %s, which no brick declares", file, command.Name, name))
			case call == "" || other != own:
				v = append(v, fmt.Sprintf("%s: `%s` also asks %s, a call of another noun: beside its own call a command asks the calls of its noun alone, and says under `asks` why it asks another", file, command.Name, name))
			default:
				asked[name] = true
			}
		}
		for _, name := range slices.Sorted(maps.Keys(command.Asks)) {
			switch other, _, _ := strings.Cut(name, "."); {
			case owner[name] == "":
				v = append(v, fmt.Sprintf("%s: `%s` asks %s, which no brick declares", file, command.Name, name))
			case strings.TrimSpace(command.Asks[name]) == "":
				v = append(v, fmt.Sprintf("%s: `%s` asks %s, a call of another noun, and does not say why", file, command.Name, name))
			case call != "" && other == own:
				v = append(v, fmt.Sprintf("%s: `%s` asks %s with a reason, and it is a call of its own noun: it goes under `also`", file, command.Name, name))
			}
		}
	}
	for _, excepted := range line.Exceptions {
		switch {
		case !seen[excepted.Command]:
			v = append(v, fmt.Sprintf("%s: excepts `%s`, which is no command", file, excepted.Command))
		case strings.TrimSpace(excepted.Because) == "":
			v = append(v, fmt.Sprintf("%s: excepts `%s` as %s and does not say why", file, excepted.Command, excepted.Call))
		case excepted.Call == named(excepted.Command):
			v = append(v, fmt.Sprintf("%s: excepts `%s` as %s, the name it has already", file, excepted.Command, excepted.Call))
		case seen[wordsOf(excepted.Call)]:
			v = append(v, fmt.Sprintf("%s: excepts `%s` as %s, which `%s` is already", file, excepted.Command, excepted.Call, wordsOf(excepted.Call)))
		}
	}
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		if brick.Extension != nil {
			continue
		}
		declaration := brickPath + "/" + brick.Declaration()
		p := brick.Publishes
		for _, name := range p.Owed {
			switch {
			case brick.Status != "living":
				v = append(v, fmt.Sprintf("%s: owes %s: an outline says every call it will give under `calls`; `owed` is what a living brick does not answer yet", declaration, name))
			case slices.Contains(p.Calls, name):
				v = append(v, fmt.Sprintf("%s: owes %s, which it answers", declaration, name))
			}
		}
		for _, name := range slices.Concat(p.Calls, p.Owed) {
			why, excused := p.Uncommanded[name]
			reached := is[name] != "" || asked[name]
			switch {
			case strings.HasPrefix(name, hiddenGroup+"."):
				v = append(v, fmt.Sprintf("%s: declares %s: `%s` is the hidden noun of the command line, and no call", declaration, name, hiddenGroup))
			case reached && excused:
				v = append(v, fmt.Sprintf("%s: says no command reaches %s, and one does", declaration, name))
			case !reached && !excused:
				v = append(v, fmt.Sprintf("%s: declares %s, and no command of %s is `%s`: name a command so, except one with its reason, or say under `uncommanded` who asks it", declaration, name, file, wordsOf(name)))
			case excused && strings.TrimSpace(why) == "":
				v = append(v, fmt.Sprintf("%s: says no command reaches %s, and not who asks it", declaration, name))
			}
		}
		for _, name := range slices.Sorted(maps.Keys(p.Uncommanded)) {
			if !slices.Contains(slices.Concat(p.Calls, p.Owed), name) {
				v = append(v, fmt.Sprintf("%s: says no command reaches %s, which it does not declare", declaration, name))
			}
		}
	}
	return v
}
