package skeleton

import (
	"fmt"
	"io/fs"
	"maps"
	"path"
	"regexp"
	"slices"
	"strings"
	"unicode"
)

// value: where the command line draws: the generic UI, which knows no noun, the presenters, and the list of the
// calls of the core no presenter draws yet.
const (
	genericUI      = "presentation/ui"
	presenterHome  = "presentation/presenter"
	presenterTable = "presenters.go"
	pendingDrawn   = "pending.txt"
)

// value: what a presenter may not reach for, since each is a choice the engine makes: an order, a sum, a time.
var (
	deciding     = []string{"sort", "slices", "maps", "math", "time"}
	tableKey     = regexp.MustCompile(`(?m)^\s*"([a-z][a-z-]*\.[a-z][a-z-]*)":`)
	ordered      = regexp.MustCompile(`<=|>=|<-|[<>]`)
	emptiness    = regexp.MustCompile(`\bfor\s+range\b`)
	quoted       = regexp.MustCompile("(?s)\"(?:[^\"\\\\\\n]|\\\\.)*\"|`[^`]*`|'(?:[^'\\\\]|\\\\.)*'|//[^\\n]*")
	wordOf       = regexp.MustCompile(`[A-Za-z]+`)
	environRead  = regexp.MustCompile(`\bos\.(Getenv|LookupEnv)\(([^)]*)\)`)
	environWhole = regexp.MustCompile(`\bos\.(Environ|ExpandEnv)\b`)
)

// value: the variables the terminal adapter reads to know who reads a stream, each set by another tool or by Spwn
// for one invocation, and no other.
var whoReads = []string{"TERM", "NO_COLOR", "CI", "CLAUDECODE", "SPWN_CLI_TERMINAL", "SPWN_CLI_SESSION"}

func (t Tree) codeOf(dir string) []string {
	var kept []string
	for _, file := range t.files(dir, isGo) {
		if !t.proof(file) && !strings.HasSuffix(file, "_test.go") {
			kept = append(kept, file)
		}
	}
	return kept
}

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

// invariant: a presenter decides nothing: it draws the document it is handed in the order it is given, and an order,
// a count, a size, a test of emptiness, a comparison or a time is the engine's to give, so the three outputs of one
// document say the same.
func (t Tree) undecided() []string {
	var v []string
	for _, file := range t.codeOf(path.Join(t.face(), presenterHome)) {
		for _, imported := range t.imports(file) {
			if slices.Contains(deciding, imported) {
				v = append(v, fmt.Sprintf("%s: imports %s: a presenter decides nothing, and draws the document in the order it is given", file, imported))
			}
		}
		raw, _ := fs.ReadFile(t.FS, file)
		code := quoted.ReplaceAllString(string(raw), `""`)
		for _, counting := range []string{"len(", "cap("} {
			if strings.Contains(code, counting) {
				v = append(v, fmt.Sprintf("%s: says %s: a count is the engine to give; a presenter draws the document it is handed", file, counting))
			}
		}
		if emptiness.MatchString(code) {
			v = append(v, fmt.Sprintf("%s: ranges over a list to hold nothing of it: whether a list is empty is the engine to say; a presenter asks the document", file))
		}
		for _, operator := range ordered.FindAllString(code, -1) {
			if operator != "<-" {
				v = append(v, fmt.Sprintf("%s: compares with %s: a presenter decides nothing, and an order or a threshold is the engine to give", file, operator))
				break
			}
		}
	}
	return v
}

// invariant: once the command line draws, every call of the core is drawn by its presenter or waits on one line of
// the pending list, never both, and the list names no call the core does not declare, so it only shrinks. A page of
// blocks, and every call of an extension, is drawn by the generic presenter and needs neither.
func (t Tree) drawn() []string {
	var v []string
	home := path.Join(t.face(), presenterHome)
	if len(t.codeOf(home)) == 0 {
		return nil
	}
	raw, _ := fs.ReadFile(t.FS, path.Join(home, presenterTable))
	var table []string
	for _, key := range tableKey.FindAllStringSubmatch(string(raw), -1) {
		table = append(table, key[1])
	}
	listed, _ := fs.ReadFile(t.FS, path.Join(home, pendingDrawn))
	var pending []string
	for _, line := range strings.Split(string(listed), "\n") {
		if line = strings.TrimSpace(line); line != "" {
			pending = append(pending, line)
		}
	}
	calls := t.declaredCalls()
	for _, name := range slices.Sorted(maps.Keys(calls)) {
		inTable, waits := slices.Contains(table, name), slices.Contains(pending, name)
		switch {
		case inTable && waits:
			v = append(v, fmt.Sprintf("%s: %s is pending, and %s draws it: the pending list only shrinks", home, name, presenterTable))
		case !inTable && !waits:
			v = append(v, fmt.Sprintf("%s: %s is drawn by no presenter and waits on no line of %s", home, name, pendingDrawn))
		}
	}
	for _, name := range slices.Concat(table, pending) {
		if _, declared := calls[name]; !declared {
			v = append(v, fmt.Sprintf("%s: %s is no call of the core", home, name))
		}
	}
	return v
}

// invariant: the terminal adapter reads the variables that say who reads a stream, each named, and no other, and
// never the whole environment.
func (t Tree) readers() []string {
	var v []string
	for _, file := range t.codeOf(path.Join(t.face(), readerAdapter)) {
		raw, _ := fs.ReadFile(t.FS, file)
		for _, read := range environRead.FindAllStringSubmatch(string(raw), -1) {
			if name := strings.Trim(read[2], `"`); !strings.HasPrefix(read[2], `"`) || !slices.Contains(whoReads, name) {
				v = append(v, fmt.Sprintf("%s: reads %s: the terminal adapter reads %v, which say who reads, and no other variable", file, read[2], whoReads))
			}
		}
		if whole := environWhole.FindString(string(raw)); whole != "" {
			v = append(v, fmt.Sprintf("%s: says %s: the terminal adapter reads each variable it needs by name, never the whole environment", file, whole))
		}
	}
	return v
}
