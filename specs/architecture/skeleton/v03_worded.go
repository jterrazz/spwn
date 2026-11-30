package skeleton

import (
	"io/fs"
	"path"
	"regexp"
	"slices"
)

var ruleV03 = Rule{ID: "V-03", Name: "the tree says plugin", Protects: "one word for the one installable thing, in every zone, in the manual and at the root: the word it replaced stays only where a tool or the anatomy fixes it, each on a short list", Check: Tree.worded}

// value: the short list of what still says the word, each a name a tool or the anatomy fixes: the manifest of npm, and the one of Swift with its lock, by name;
// the clause that opens a Go file, in a file or in the text of one a proof writes; the key of the workspace of pnpm;
// the folder of the anatomy a zone says it holds.
var fixed = []*regexp.Regexp{
	regexp.MustCompile(`package\.json`),
	regexp.MustCompile(`Package\.(swift|resolved)`),
	regexp.MustCompile(`(?m)(^|")package [a-z_]+($|\\n)`),
	regexp.MustCompile(`(?m)^packages:$`),
	regexp.MustCompile(`(?m)^ +- package$`),
}

// invariant: the word is refused as the vocabulary of this tree, never as the syntax another tool requires. Each
// form is one whole line, in the one file its tool reads, by the name the tool fixes: the table of the manifest of
// Cargo, the table of each crate in its lock, the line that declares the manifest of Swift. Everything else in
// those files is read like any file.
var required = map[string]*regexp.Regexp{
	"Cargo.toml":    regexp.MustCompile(`(?m)^\[package\]$`),
	"Cargo.lock":    regexp.MustCompile(`(?m)^\[\[package\]\]$`),
	"Package.swift": regexp.MustCompile(`(?m)^let package = Package\($`),
}

// value: the files of the root a tool writes whole, which nobody words.
var locked = []string{"pnpm-lock.yaml", "go.sum"}

// invariant: the tree says plugin: the word it replaced is in no file of a zone, of the manual or of the root, but
// in the forms of the short list. What is replaced and the map of where it goes are not read, nor are these laws,
// which must say the word to refuse it.
func (t Tree) worded() []string {
	var v []string
	read := slices.Concat(t.zoneFiles(func(string) bool { return true }), t.files("docs", func(string) bool { return true }))
	for _, entry := range t.entries(".") {
		if !entry.IsDir() && !slices.Contains(locked, entry.Name()) {
			read = append(read, entry.Name())
		}
	}
	for _, file := range read {
		raw, _ := fs.ReadFile(t.FS, file)
		for _, form := range fixed {
			raw = form.ReplaceAll(raw, nil)
		}
		if form, ofATool := required[path.Base(file)]; ofATool {
			raw = form.ReplaceAll(raw, nil)
		}
		if retired.Match(raw) {
			v = append(v, file+": says `package`: a thing a machine can have is a plugin")
		}
	}
	return v
}
