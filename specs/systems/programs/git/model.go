package git

import (
	"strings"

	"spwn.sh/specs/systems/program"
)

// value: the file the global configuration of git is, under the home of the user.
const global = ".gitconfig"

// value: `git config --global`, as far as a case has said what it answers: a key is set, read back, listed and unset.
// A key git refuses, a key read or unset that the file does not hold and a list with no file are answered by a silent
// or a fatal exit no case has said yet, so each is unproven.
func Model() program.Model {
	return program.Model{
		Program: "git",
		Claims: []program.Claim{
			{Shape: "config --global --get <key>", Answer: get},
			{Shape: "config --global --list", Answer: list},
			{Shape: "config --global --unset-all <key>", Answer: unset},
			{Shape: "config --global <key> <value>", Answer: set},
		},
		Observe: observe,
	}
}

// value: one line of the file: a section opened, or a key of the section above it.
type line struct {
	section string
	key     string
	value   string
}

// value: the file, line by line; a file that is not there holds no line.
func read(state program.State) []line {
	var lines []line
	section := ""
	for _, raw := range strings.Split(state.Files[state.Home+"/"+global], "\n") {
		text := strings.TrimSpace(raw)
		switch {
		case text == "":
		case strings.HasPrefix(text, "[") && strings.HasSuffix(text, "]"):
			section = strings.ToLower(strings.Trim(text, "[]"))
			lines = append(lines, line{section: section})
		default:
			key, value, _ := strings.Cut(text, "=")
			lines = append(lines, line{section: section, key: strings.ToLower(strings.TrimSpace(key)), value: strings.TrimSpace(value)})
		}
	}
	return lines
}

// invariant: git writes a section as its name in brackets and each key under it indented by a tab; it keeps the
// header of a section whose last key was unset.
func write(state program.State, lines []line) program.State {
	next := state.Clone()
	if next.Files == nil {
		next.Files = map[string]string{}
	}
	var text strings.Builder
	for _, l := range lines {
		if l.key == "" {
			text.WriteString("[" + l.section + "]\n")
			continue
		}
		text.WriteString("\t" + l.key + " = " + l.value + "\n")
	}
	next.Files[state.Home+"/"+global] = text.String()
	return next
}

// value: a key is a section, a dot and a name.
func split(name string) (section, key string, ok bool) {
	dot := strings.LastIndex(name, ".")
	if dot < 1 || dot == len(name)-1 {
		return "", "", false
	}
	return strings.ToLower(name[:dot]), strings.ToLower(name[dot+1:]), true
}

var unproven = program.Answer{Unproven: true}

func get(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	section, key, ok := split(words["key"])
	if !ok {
		return unproven, state
	}
	found, value := false, ""
	for _, l := range read(state) {
		if l.section == section && l.key == key {
			found, value = true, l.value
		}
	}
	if !found {
		return unproven, state
	}
	return program.Answer{Stdout: value + "\n"}, state
}

func list(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
	if _, ok := state.Files[state.Home+"/"+global]; !ok {
		return unproven, state
	}
	var text strings.Builder
	for _, key := range observe(state) {
		text.WriteString(key + "\n")
	}
	return program.Answer{Stdout: text.String()}, state
}

func unset(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	section, key, ok := split(words["key"])
	if !ok {
		return unproven, state
	}
	lines := read(state)
	kept := lines[:0:0]
	for _, l := range lines {
		if l.section != section || l.key != key {
			kept = append(kept, l)
		}
	}
	if len(kept) == len(lines) {
		return unproven, state
	}
	return program.Answer{}, write(state, kept)
}

func set(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	section, key, ok := split(words["key"])
	if !ok {
		return unproven, state
	}
	lines := read(state)
	for i, l := range lines {
		if l.section == section && l.key == key {
			lines[i].value = words["value"]
			return program.Answer{}, write(state, lines)
		}
	}
	at := -1
	for i, l := range lines {
		if l.section == section {
			at = i
		}
	}
	added := line{section: section, key: key, value: words["value"]}
	if at < 0 {
		return program.Answer{}, write(state, append(lines, line{section: section}, added))
	}
	return program.Answer{}, write(state, append(lines[:at+1], append([]line{added}, lines[at+1:]...)...))
}

// value: each key the file holds, as `git config --list` says one: its section, a dot, its name, `=`, its value.
func observe(state program.State) []string {
	var keys []string
	for _, l := range read(state) {
		if l.key != "" {
			keys = append(keys, l.section+"."+l.key+"="+l.value)
		}
	}
	return keys
}
