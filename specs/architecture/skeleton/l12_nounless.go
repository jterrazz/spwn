package skeleton

import (
	"fmt"
	"io/fs"
	"path"
	"regexp"
	"slices"
	"strings"
	"unicode"
)

var ruleL12 = Rule{ID: "L-12", Name: "the generic UI names no noun", Protects: "what draws a heading, fields, a table, lines and a refusal is the same for every call: no identifier or literal of it names a noun of the command line, in either number, so a feature never reaches it", Check: Tree.nounless}

const genericUI = "presentation/ui"

var wordOf = regexp.MustCompile(`[A-Za-z]+`)

// value: the nouns of the command line: the first word of each command of two words, and the noun of each call a
// brick or an extension gives, each also in its other number.
func (t Tree) commandNouns() []string {
	var nouns []string
	for _, command := range t.commandLine().Commands {
		if noun, _, two := strings.Cut(command.Name, " "); two {
			nouns = append(nouns, noun)
		}
	}
	for name := range t.declaredCalls() {
		noun, _, _ := strings.Cut(name, ".")
		nouns = append(nouns, noun)
	}
	for _, brickPath := range t.extensions() {
		nouns = append(nouns, t.Bricks[brickPath].Name)
	}
	var forms []string
	for _, noun := range nouns {
		forms = append(forms, noun, strings.TrimSuffix(noun, "s"), noun+"s")
	}
	slices.Sort(forms)
	return slices.Compact(forms)
}

// value: the words of a source, each identifier cut at its capitals and every literal read word by word, in lower case.
func wordsIn(source string) []string {
	var words []string
	for _, word := range wordOf.FindAllString(source, -1) {
		start := 0
		for i, r := range word {
			if i > 0 && unicode.IsUpper(r) {
				words = append(words, strings.ToLower(word[start:i]))
				start = i
			}
		}
		words = append(words, strings.ToLower(word[start:]))
	}
	return words
}

// invariant: the generic UI of the command line names no noun of it, in an identifier or a literal, in either
// number: what it draws is a heading, fields, a table, lines and a refusal, whoever answered them.
func (t Tree) nounless() []string {
	var v []string
	nouns := t.commandNouns()
	for _, file := range t.codeOf(path.Join(t.face(), genericUI)) {
		raw, _ := fs.ReadFile(t.FS, file)
		var named []string
		for _, word := range wordsIn(string(raw)) {
			if _, found := slices.BinarySearch(nouns, word); found && !slices.Contains(named, word) {
				named = append(named, word)
			}
		}
		for _, noun := range named {
			v = append(v, fmt.Sprintf("%s: names `%s`, a noun of the command line: the generic UI draws blocks, and a presenter names what they hold", file, noun))
		}
	}
	return v
}
