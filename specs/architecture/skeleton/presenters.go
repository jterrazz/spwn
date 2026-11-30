package skeleton

import (
	"regexp"
	"strings"
)

// value: where the command line draws: the generic UI, which knows no noun, the presenters, and the list of the
// calls of the core no presenter draws yet.
const (
	presenterHome = "presentation/presenter"
)

// value: what a presenter may not reach for, since each is a choice the engine makes: an order, a sum, a time.
var (
	emptiness = regexp.MustCompile(`\bfor\s+range\b`)
	quoted    = regexp.MustCompile("(?s)\"(?:[^\"\\\\\\n]|\\\\.)*\"|`[^`]*`|'(?:[^'\\\\]|\\\\.)*'|//[^\\n]*")
)

func (t Tree) codeOf(dir string) []string {
	var kept []string
	for _, file := range t.files(dir, isGo) {
		if !t.proof(file) && !strings.HasSuffix(file, "_test.go") {
			kept = append(kept, file)
		}
	}
	return kept
}
