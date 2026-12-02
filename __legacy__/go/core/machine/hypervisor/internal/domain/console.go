package domain

import (
	"regexp"
	"strings"
)

// value: the colors and cursor moves a guest's terminal writes, which a console line is read without.
var escapes = regexp.MustCompile(`\x1b\[[0-9;?]*[\x20-\x2f]*[\x40-\x7e]`)

// invariant: a console is read as words: each line loses the escapes of a terminal and its carriage return, a line
// left blank says nothing and is dropped, and of what is left the last most lines are kept, zero keeping all.
func Meaningful(written string, most int) []string {
	kept := []string{}
	for line := range strings.Lines(written) {
		line = escapes.ReplaceAllString(strings.TrimRight(line, "\r\n"), "")
		line = strings.TrimRight(line, "\r")
		if strings.TrimSpace(line) != "" {
			kept = append(kept, line)
		}
	}
	if most > 0 && len(kept) > most {
		kept = kept[len(kept)-most:]
	}
	return kept
}
