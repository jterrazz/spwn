package skeleton

import (
	"fmt"
	"io/fs"
	"path"
	"regexp"
	"strings"
)

var ruleL10 = Rule{ID: "L-10", Name: "a row is given a tone, never a colour", Protects: "what a person sees is said the same to a pipe: the tones are one closed list of the command line, each with what it means, a presenter names one, and the one adapter that knows who reads writes the escape of the terminal", Check: Tree.toned}

// invariant: a row is given a tone, never a colour. The tones are one closed list of the command line, each with
// what it means; a presenter names one, and the adapter that knows who reads is the one place that turns it into an
// escape of the terminal, or into nothing.
func (t Tree) toned() []string {
	var v []string
	file := path.Join(t.face(), messagesFile)
	tones := t.sayings().Tones
	if len(tones) == 0 {
		v = append(v, fmt.Sprintf("%s: declares no tone: the tones a row may take are one closed list, each with what it means", file))
	}
	seen := map[string]bool{}
	for _, tone := range tones {
		switch {
		case !inputName.MatchString(tone.Name) || seen[tone.Name]:
			v = append(v, fmt.Sprintf("%s: the tone %q is not one lowercase name, or is declared twice", file, tone.Name))
		case strings.TrimSpace(tone.Means) == "":
			v = append(v, fmt.Sprintf("%s: the tone %s does not say what it means", file, tone.Name))
		}
		seen[tone.Name] = true
	}
	face := t.face()
	for _, file := range t.files(face, isGo) {
		if t.proof(file) || strings.HasPrefix(file, path.Join(face, readerAdapter)+"/") {
			continue
		}
		raw, _ := fs.ReadFile(t.FS, file)
		for _, named := range tonePicked.FindAllSubmatch(raw, -1) {
			if !seen[string(named[1])] {
				v = append(v, fmt.Sprintf("%s: gives a row the tone %q, which is none the command line declares", file, named[1]))
			}
		}
		if escape.Match(raw) {
			v = append(v, fmt.Sprintf("%s: writes an escape of the terminal: what draws names a tone, and %s alone turns it into a colour", file, readerAdapter))
		}
	}
	return v
}

// value: an escape of the terminal, written as code writes it or as the byte itself.
// value: a tone as a presenter gives it to a row.
var tonePicked = regexp.MustCompile(`Tone:\s*"([^"]*)"`)

var escape = regexp.MustCompile(`\\x1[bB]|\\033|\\u001[bB]|\\e\[|\x1b`)
