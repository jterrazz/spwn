package skeleton

import (
	"fmt"
	"io/fs"
	"path"
	"regexp"
	"slices"
	"strings"
)

var ruleL19 = Rule{ID: "L-19", Name: "`--json` answers one envelope", Protects: "the wire of `--json` is reserved before any presenter is written: an answer is `data`, the document the call answered, then `citation`, where a person reads the same thing, null until one is printed, then `machine`, the machine `--on` or `spwn use` named; the command line declares the three keys and the one adapter that writes `--json` says them, so a citation breaks no reader the day it comes", Check: Tree.enveloped}

// value: the three keys of the envelope, in their order, and the ones that may be empty.
var (
	envelopeKeys  = []string{"data", "citation", "machine"}
	envelopeEmpty = []string{"citation", "machine"}
)

// invariant: `--json` answers one envelope, reserved before any presenter is written: `data`, the document the call
// answered, never empty, then `citation`, where a person reads the same thing, then `machine`, the machine the
// command line named, both of which may be empty. The command line declares the three keys, each with what it holds,
// and the one adapter that writes `--json` says them on the wire, so the day a citation is printed no reader of
// `--json` breaks, and an answer redirected by `spwn use` names where it was answered.
func (t Tree) enveloped() []string {
	var v []string
	envelopeWriter := path.Join(t.face(), dataAdapter)
	file := path.Join(t.face(), messagesFile)
	slots := t.sayings().Envelope
	keys := make([]string, len(slots))
	for i, slot := range slots {
		keys[i] = slot.Key
		if strings.TrimSpace(slot.Holds) == "" {
			v = append(v, fmt.Sprintf("%s: the key `%s` of the envelope does not say what it holds", file, slot.Key))
		}
		if slot.Empty != slices.Contains(envelopeEmpty, slot.Key) {
			v = append(v, fmt.Sprintf("%s: the key `%s` of the envelope says it may be empty: %v; `data` is never empty, and `citation` and `machine` may be", file, slot.Key, slot.Empty))
		}
	}
	if !slices.Equal(keys, envelopeKeys) {
		v = append(v, fmt.Sprintf("%s: the envelope of `--json` holds the keys %v: it is %v, in that order, and nothing else", file, keys, envelopeKeys))
	}
	written := ""
	for _, source := range t.files(envelopeWriter, isGo) {
		if !t.proof(source) && !strings.HasSuffix(source, "_test.go") {
			raw, _ := fs.ReadFile(t.FS, source)
			written += string(raw)
		}
	}
	for _, key := range envelopeKeys {
		if !strings.Contains(written, "`json:\""+key+"\"`") && !strings.Contains(written, "`json:\""+key+",") {
			v = append(v, fmt.Sprintf("%s: writes no key `%s`: what answers `--json` writes the envelope, %v, and `citation` is null until one is printed", envelopeWriter, key, envelopeKeys))
		}
	}
	if shape := envelopeShape.FindStringSubmatch(written); shape != nil {
		var tags []string
		for _, tag := range jsonTag.FindAllStringSubmatch(shape[1], -1) {
			tags = append(tags, tag[1])
		}
		if !slices.Equal(tags, envelopeKeys) {
			v = append(v, fmt.Sprintf("%s: its envelope writes the keys %v: it is %v, in that order, and nothing else", envelopeWriter, tags, envelopeKeys))
		}
	}
	for _, wrote := range jsonWrite.FindAllStringSubmatch(written, -1) {
		if !strings.HasPrefix(wrote[1], "envelope{") && !strings.HasPrefix(wrote[1], "failed(") {
			v = append(v, fmt.Sprintf("%s: writes `%s` as JSON outside the envelope: every answer of `--json` is `envelope{...}`, and a failure is the one document `failed(...)` forms", envelopeWriter, wrote[1]))
		}
	}
	if encoders := strings.Count(written, "json.NewEncoder(") + strings.Count(written, "json.MarshalIndent("); encoders > 1 {
		v = append(v, fmt.Sprintf("%s: encodes JSON in %d places: one function writes every answer of `--json`", envelopeWriter, encoders))
	}
	for _, source := range t.zoneFiles(isGo) {
		if strings.HasPrefix(source, envelopeWriter+"/") || strings.HasSuffix(source, "_test.go") {
			continue
		}
		raw, _ := fs.ReadFile(t.FS, source)
		if strings.Contains(string(raw), "type envelope struct") || strings.Contains(string(raw), "`json:\"citation\"`") {
			v = append(v, fmt.Sprintf("%s: declares an envelope of `--json`: the one envelope is written by %s, and nothing else wraps an answer", source, envelopeWriter))
		}
	}
	return v
}

var envelopeShape = regexp.MustCompile(`(?s)type envelope struct \{(.*?)\n\}`)

var jsonWrite = regexp.MustCompile(`writeJSON\([\w.]+, ([^\n]*)\)`)
