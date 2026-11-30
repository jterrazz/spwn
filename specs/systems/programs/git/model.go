package git

import (
	"path"
	"slices"
	"strings"

	"spwn.sh/specs/systems/program"
)

// value: the file the global configuration of git is, under the home of the user.
const global = ".gitconfig"

// value: `git config`, as far as a case has said what it answers: a key of the global file, of a section or of a
// subsection, is set, added, read back, listed with or without the files it includes outside a repository, and unset,
// by its name or by its name and value; a key is set in a file named by its path from the working directory, which is
// the home, and refused when the folder of that file is not there. A key set with no section is refused as git refuses it. Any other key git refuses, a key read or unset
// that the file does not hold and a list with no file are answered by a silent or a fatal exit no case has said yet,
// so each is unproven.
//
// It answers too the copies of a shared source, as the engine's git runs them, its hooks off and https and ssh the
// only transports allowed: a clone or a fetch over a transport run as a program (`ext::`) or of a local file
// (`file://`) is refused with exit 128 before anything is reached, a clone into a folder that holds a file and a fetch
// into a copy that is not there too, and `init --quiet` makes the repository a fetch runs in. A clone or a fetch that
// reaches an address is unproven, since no state holds a repository behind one.
func Model() program.Model {
	return program.Model{
		Program: "git",
		Claims: []program.Claim{
			{Shape: guarded + " clone --quiet --no-checkout --no-tags -- <address> <into>", Answer: clone},
			{Shape: guarded + " -C <copy> fetch --quiet --no-tags -- <address> HEAD", Answer: fetch},
			{Shape: "init --quiet <folder>", Answer: initialised},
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

// value: one line of a file: a section opened, with its header as it is written, or a key of the section above it. A
// section is known by its name in lowercase, then a dot and its subsection as written, as `includeif.gitdir:/`.
type line struct {
	section string
	header  string
	key     string
	value   string
}

// value: the section a header names, as `includeIf "gitdir:/"` names `includeif.gitdir:/`.
func named(header string) string {
	name, sub, found := strings.Cut(header, " ")
	if !found {
		return strings.ToLower(header)
	}
	return strings.ToLower(name) + "." + strings.Trim(strings.TrimSpace(sub), `"`)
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
			header := strings.Trim(text, "[]")
			section = named(header)
			lines = append(lines, line{section: section, header: header})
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
			text.WriteString("[" + l.header + "]\n")
			continue
		}
		text.WriteString("\t" + l.key + " = " + l.value + "\n")
	}
	next.Files[at(state, file)] = text.String()
	return next
}

// value: a key is a section, a dot and a name, or a section, a dot, a subsection, a dot and a name: the section is said
// as a line knows it, and its header as git writes it when it opens one, as `includeIf.gitdir:/.path` is the key
// `path` of `[includeIf "gitdir:/"]`.
func split(name string) (section, header, key string, ok bool) {
	first, last := strings.Index(name, "."), strings.LastIndex(name, ".")
	if first < 1 || last == len(name)-1 {
		return "", "", "", false
	}
	header = name[:first]
	if first < last {
		header += ` "` + name[first+1:last] + `"`
	}
	return named(header), header, strings.ToLower(name[last+1:]), true
}

var unproven = program.Answer{Unproven: true}

func get(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	section, _, key, ok := split(words["key"])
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
	return listed(state, keys(state, global))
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
	section, _, key, ok := split(name)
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
	if !strings.Contains(words["key"], ".") {
		return sectionless(words["key"]), state
	}
	return placed(state, global, words["key"], words["value"], true)
}

func add(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	return placed(state, global, words["key"], words["value"], false)
}

// invariant: a key with no dot names no section: git refuses to set it with exit 2 and a line on stderr, and writes
// nothing, as git 2.43 did on a bench run of 2026-11-30.
func sectionless(key string) program.Answer {
	return program.Answer{Stderr: "error: key does not contain a section: " + key + "\n", Exit: 2}
}

// invariant: git writes a file of its own through a lock beside it, so a file whose folder is not there is refused
// with exit 255 and a line on stderr naming the path as it was given, and nothing is written, as git 2.43 did on a
// bench run of 2026-11-30.
func setIn(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	if !state.Holds(path.Dir(at(state, words["path"]))) {
		return program.Answer{Stderr: "error: could not lock config file " + words["path"] + ": No such file or directory\n", Exit: 255}, state
	}
	return placed(state, words["path"], words["key"], words["value"], true)
}

// value: a file with a key written: in place of its last line when it replaces, else as a new line at the end of the
// last section of its name, or of a section opened at the end of the file.
func placed(state program.State, file, name, value string, replaces bool) (program.Answer, program.State) {
	section, header, key, ok := split(name)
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
		return program.Answer{}, write(state, file, append(lines, line{section: section, header: header}, added))
	}
	return program.Answer{}, write(state, file, append(lines[:last+1], append([]line{added}, lines[last+1:]...)...))
}

// value: each key a file holds, as `git config --list` says one: its section, a dot, its name, `=`, its value; the
// `path` of each section followed is followed by the keys of the file it names, a path from the home when it opens
// with `~/`, and otherwise from the directory of the file that names it.
func keys(state program.State, file string, follows ...string) []string {
	var said []string
	for _, l := range read(state, file) {
		if l.key == "" {
			continue
		}
		said = append(said, l.section+"."+l.key+"="+l.value)
		if slices.Contains(follows, l.section) && l.key == "path" {
			named, fromHome := strings.CutPrefix(l.value, "~/")
			if !fromHome {
				named = path.Join(path.Dir(file), l.value)
			}
			said = append(said, keys(state, named)...)
		}
	}
	return said
}

// value: the section whose path git follows wherever it runs, and the one it follows in every repository and outside
// none, as git 2.43 did on a bench run of 2026-11-30.
const (
	include    = "include"
	everywhere = "includeif.gitdir:/"
)

func listIncluded(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
	return listed(state, keys(state, global, include))
}

// value: the words every run of the engine's git leads with: no hook runs, and no transport but https and ssh.
const guarded = "-c core.hooksPath=/dev/null -c protocol.allow=never -c protocol.https.allow=always -c protocol.ssh.allow=always"

// value: the transport git refuses an address over when only https and ssh are allowed, none for one it would reach.
func refused(address string) (string, bool) {
	switch {
	case strings.HasPrefix(address, "ext::"):
		return "ext", true
	case strings.HasPrefix(address, "file://"):
		return "file", true
	}
	return "", false
}

func fatal(text string) program.Answer {
	return program.Answer{Stderr: "fatal: " + text + "\n", Exit: 128}
}

// invariant: a clone into a folder that holds anything is refused before its address is read, then a transport that is
// not allowed, and nothing is written, as git 2.43 did on a bench run of 2026-11-30.
func clone(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	into := at(state, words["into"])
	for file := range state.Files {
		if strings.HasPrefix(file, into+"/") {
			return fatal("destination path '" + words["into"] + "' already exists and is not an empty directory."), state
		}
	}
	if transport, ok := refused(words["address"]); ok {
		return fatal("transport '" + transport + "' not allowed"), state
	}
	return unproven, state
}

// invariant: a fetch runs in its copy by `-C`, refused when that folder is not there, then when it holds no
// repository, which no case says yet, then on a transport that is not allowed; refused over `file://`, git has
// written an empty `FETCH_HEAD` first, as git 2.43 did on a bench run of 2026-11-30.
func fetch(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	copy := at(state, words["copy"])
	if !state.Holds(copy) {
		return fatal("cannot change to '" + words["copy"] + "': No such file or directory"), state
	}
	if !state.Holds(copy + "/.git") {
		return unproven, state
	}
	transport, ok := refused(words["address"])
	if !ok {
		return unproven, state
	}
	if transport == "file" {
		next := state.Clone()
		if next.Files == nil {
			next.Files = map[string]string{}
		}
		next.Files[copy+"/.git/FETCH_HEAD"] = ""
		return fatal("transport 'file' not allowed"), next
	}
	return fatal("transport '" + transport + "' not allowed"), state
}

// value: `git init --quiet` of a folder that is not there makes it, a repository in it, and prints nothing; a folder
// that is there is unproven.
func initialised(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	folder := at(state, words["folder"])
	if state.Exists(folder) {
		return unproven, state
	}
	next := state.Clone()
	if next.Files == nil {
		next.Files = map[string]string{}
	}
	next.Files[folder+"/.git/HEAD"] = "ref: refs/heads/master\n"
	return program.Answer{}, next
}

// value: what git reads of the machine in a repository, where a commit is signed: the keys of the global file, and of
// each file it includes there.
func observe(state program.State) []string {
	return keys(state, global, include, everywhere)
}
