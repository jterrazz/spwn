package secret

import "strings"

// invariant: each secret in outside words reads Marker, word by word; every other word is kept as given, and
// withheld says one was replaced. A text a tool or a cause wrote is screened before it crosses a contract.
func Screen(text string) (kept string, withheld bool) {
	kept = privateKey.ReplaceAllLiteralString(text, Marker)
	kept = header.ReplaceAllString(kept, "${1}"+Marker)
	kept = credentials(kept)
	kept = query.ReplaceAllString(kept, "${1}"+Marker)
	kept = issued.ReplaceAllLiteralString(kept, Marker)
	kept = bareRuns(kept)
	return kept, kept != text
}

func Kept(text string) string {
	kept, _ := Screen(text)
	return kept
}

// value: whether text holds a shape that names its issuer: the set no fixture, frame or page may ever carry, since
// none collides with data.
func Issued(text string) bool {
	return issued.MatchString(text)
}

func bareRuns(text string) string {
	var b strings.Builder
	last := 0
	for _, at := range run.FindAllStringIndex(text, -1) {
		if !bare(text, at) {
			continue
		}
		b.WriteString(text[last:at[0]])
		b.WriteString(Marker)
		last = at[1]
	}
	if last == 0 {
		return text
	}
	b.WriteString(text[last:])
	return b.String()
}
