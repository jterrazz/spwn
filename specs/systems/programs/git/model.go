package git

import (
	"path"
	"slices"
	"strings"

	"spwn.sh/specs/systems/program"
)

// value: the file the global configuration of git is, under the home of the user.
const global = ".gitconfig"

// value: `git config`, as far as a case has said what it answers: a key of the global file is set, added, read back,
// listed with or without the files it includes, and unset, by its name or by its name and value; a key is set in a
// file named by its path from the working directory, which is the home. A key git refuses, a key read or unset that
// the file does not hold and a list with no file are answered by a silent or a fatal exit no case has said yet, so
// each is unproven.
func Model() program.Model {
	return program.Model{
		Program: "git",
		Claims: []program.Claim{
			{Shape: "config --global --get <key>", Answer: get},
			{Shape: "config --global --list", Answer: list},
			{Shape: "config --global --includes --list", Answer: listIncluded},
			{Shape: "config --global --unset-all <key>", Answer: unset},
			{Shape: "config --global --fixed-value --unset-all <key> <value>", Answer: unsetValue},
			{Shape: "config --global --add <key> <value>", Answer: add},
			{Shape: "config --global <key> <value>", Answer: set},
			{Shape: "config --file <path> <key> <value>", Answer: setIn},
		},
		Observe: observe,
	}
}

// value: one line of a file: a section opened, or a key of the section above it.
type line struct {
	section string
	key     string
	value   string
}

// value: where a file is in the state: a path from the home, the one working directory a case and a step run in.
func at(state program.State, file string) string {
	return state.Home + "/" + path.Clean(file)
}

// value: a file, line by line; a file that is not there holds no line.
func read(state program.State, file string) []line {
	var lines []line
	section := ""
	for _, raw := range strings.Split(state.Files[at(state, file)], "\n") {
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

// invariant: git writes a section as its name in brackets and each key under it indented by a tab.
func write(state program.State, file string, lines []line) program.State {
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
	next.Files[at(state, file)] = text.String()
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
	for _, l := range read(state, global) {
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
	return listed(state, keys(state, global, false))
}

func listIncluded(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
	return listed(state, observe(state))
}

func listed(state program.State, keys []string) (program.Answer, program.State) {
	if _, ok := state.Files[at(state, global)]; !ok {
		return unproven, state
	}
	var text strings.Builder
	for _, key := range keys {
		text.WriteString(key + "\n")
	}
	return program.Answer{Stdout: text.String()}, state
}

func unset(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	return removed(state, words["key"], func(string) bool { return true })
}

func unsetValue(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	return removed(state, words["key"], func(value string) bool { return value == words["value"] })
}

// invariant: the global file with every line of a key whose value is picked taken out, and the header of each section
// that loses its last key so; unproven when no line is. Git 2.43 does so, on a bench run of 2026-11-30.
func removed(state program.State, name string, picked func(value string) bool) (program.Answer, program.State) {
	section, key, ok := split(name)
	if !ok {
		return unproven, state
	}
	lines := read(state, global)
	var kept, block []line
	removed, emptied := 0, false
	flush := func() {
		if !emptied || slices.ContainsFunc(block, func(l line) bool { return l.key != "" }) {
			kept = append(kept, block...)
		}
		block, emptied = nil, false
	}
	for _, l := range lines {
		if l.key == "" {
			flush()
		}
		if l.key != "" && l.section == section && l.key == key && picked(l.value) {
			removed++
			emptied = true
			continue
		}
		block = append(block, l)
	}
	flush()
	if removed == 0 {
		return unproven, state
	}
	return program.Answer{}, write(state, global, kept)
}

func set(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	return placed(state, global, words["key"], words["value"], true)
}

func add(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	return placed(state, global, words["key"], words["value"], false)
}

func setIn(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	return placed(state, words["path"], words["key"], words["value"], true)
}

// value: a file with a key written: in place of its last line when it replaces, else as a new line at the end of the
// last section of its name, or of a section opened at the end of the file.
func placed(state program.State, file, name, value string, replaces bool) (program.Answer, program.State) {
	section, key, ok := split(name)
	if !ok {
		return unproven, state
	}
	lines := read(state, file)
	if replaces {
		for i := len(lines) - 1; i >= 0; i-- {
			if lines[i].section == section && lines[i].key == key {
				lines[i].value = value
				return program.Answer{}, write(state, file, lines)
			}
		}
	}
	last := -1
	for i, l := range lines {
		if l.section == section {
			last = i
		}
	}
	added := line{section: section, key: key, value: value}
	if last < 0 {
		return program.Answer{}, write(state, file, append(lines, line{section: section}, added))
	}
	return program.Answer{}, write(state, file, append(lines[:last+1], append([]line{added}, lines[last+1:]...)...))
}

// value: each key a file holds, as `git config --list` says one: its section, a dot, its name, `=`, its value; with
// includes, each `include.path` is followed by the keys of the file it names, a path from the directory of the file
// that names it.
func keys(state program.State, file string, includes bool) []string {
	var said []string
	for _, l := range read(state, file) {
		if l.key == "" {
			continue
		}
		said = append(said, l.section+"."+l.key+"="+l.value)
		if includes && l.section == "include" && l.key == "path" {
			said = append(said, keys(state, path.Join(path.Dir(file), l.value), false)...)
		}
	}
	return said
}

// value: what git reads of the machine: the keys of the global file, and of each file it includes.
func observe(state program.State) []string {
	return keys(state, global, true)
}
