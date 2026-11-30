package domain

import "strings"

// value: one line of a diff: kept as both have it, gone from the first, or come in the second.
type Line struct {
	Op   byte
	Text string
}

// value: the ways a line of a diff is drawn.
const (
	Same byte = ' '
	Gone byte = '-'
	Come byte = '+'
)

// invariant: the diff of two texts, line by line, is the shortest script that turns the first into the second, its
// lines gone drawn before the lines that come in their place. The lines both texts open and end with are kept without
// a table: a one-line edit of a long file costs no table, and the script keeps as many lines as the full table does.
func Diff(from, to string) []Line {
	a, b := lines(from), lines(to)
	head := 0
	for head < len(a) && head < len(b) && a[head] == b[head] {
		head++
	}
	tail := 0
	for tail < len(a)-head && tail < len(b)-head && a[len(a)-1-tail] == b[len(b)-1-tail] {
		tail++
	}
	var script []Line
	for _, text := range a[:head] {
		script = append(script, Line{Same, text})
	}
	script = append(script, Table(a[head:len(a)-tail], b[head:len(b)-tail])...)
	for _, text := range a[len(a)-tail:] {
		script = append(script, Line{Same, text})
	}
	return script
}

// invariant: the script of the full table of the longest common lines: of the lines both keep, the ones kept are the
// earliest of the first text, and at each change the lines gone come before the lines that come.
func Table(a, b []string) []Line {
	longest := make([][]int, len(a)+1)
	for i := range longest {
		longest[i] = make([]int, len(b)+1)
	}
	for i := len(a) - 1; i >= 0; i-- {
		for j := len(b) - 1; j >= 0; j-- {
			if a[i] == b[j] {
				longest[i][j] = longest[i+1][j+1] + 1
			} else {
				longest[i][j] = max(longest[i+1][j], longest[i][j+1])
			}
		}
	}
	var script []Line
	i, j := 0, 0
	for i < len(a) || j < len(b) {
		switch {
		case i < len(a) && j < len(b) && a[i] == b[j]:
			script = append(script, Line{Same, a[i]})
			i, j = i+1, j+1
		case j == len(b) || i < len(a) && longest[i+1][j] >= longest[i][j+1]:
			script = append(script, Line{Gone, a[i]})
			i++
		default:
			script = append(script, Line{Come, b[j]})
			j++
		}
	}
	return script
}

// invariant: the reversed diff is the same diff drawn the other way: each line gone comes, each line come is gone, and
// at each change the lines gone are drawn first.
func Reversed(script []Line) []Line {
	out := make([]Line, 0, len(script))
	for start := 0; start < len(script); {
		if script[start].Op == Same {
			out = append(out, script[start])
			start++
			continue
		}
		end := start
		var gone, come []Line
		for ; end < len(script) && script[end].Op != Same; end++ {
			if script[end].Op == Gone {
				come = append(come, Line{Come, script[end].Text})
			} else {
				gone = append(gone, Line{Gone, script[end].Text})
			}
		}
		out = append(append(out, gone...), come...)
		start = end
	}
	return out
}

// value: the diff as a person reads it, one line each, its sign first.
func Drawn(script []Line) string {
	var out strings.Builder
	for _, line := range script {
		out.WriteByte(line.Op)
		out.WriteString(line.Text)
		out.WriteByte('\n')
	}
	return out.String()
}

func lines(text string) []string {
	if text == "" {
		return nil
	}
	return strings.Split(strings.TrimSuffix(text, "\n"), "\n")
}
