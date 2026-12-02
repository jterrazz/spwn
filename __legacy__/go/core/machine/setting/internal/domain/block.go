package domain

import (
	"fmt"
	"strings"
)

// value: the marks of one block of a file: who writes it, which block of theirs it is, and how a line of that file
// opens a comment. Two writers of one name never share a block: the space is in each marker.
type Mark struct {
	Space   string
	Name    string
	Comment string
}

func (m Mark) start() string { return m.Comment + " >>> spwn " + m.Space + " " + m.Name + " >>>" }

func (m Mark) end() string { return m.Comment + " <<< spwn " + m.Space + " " + m.Name + " <<<" }

// value: a block as a file holds it: whether it is there, the lines between its markers, and the bytes it spans, its
// two markers and their line ends included.
type Found struct {
	There    bool
	Body     string
	From, To int
}

// value: what became of a block a setting asked for, in the words a person reads.
type Outcome string

const (
	Written Outcome = "written"
	Already Outcome = "already as Spwn writes it"
	Owners  Outcome = "left as the owner has it"
	Deleted Outcome = "left out as the owner took it out"
	Taken   Outcome = "taken back"
	Absent  Outcome = "not there"
)

// value: a file whose markers do not pair: what is wrong, by its lines, counted from 1.
type Damaged struct {
	Mark  Mark
	Lines string
}

func (d Damaged) Error() string {
	return "the block " + d.Mark.Space + " " + d.Mark.Name + " is damaged: " + d.Lines
}

// invariant: a block is its start marker, then its end marker, each a whole line of its own; any other pairing is
// damage, said by its lines: a start met again before its end, an end with no start, a start that never ends, and a
// second whole block of the same marks.
func Find(text string, m Mark) (Found, error) {
	var found Found
	open, opened, offset := 0, 0, 0
	for i, line := range strings.SplitAfter(text, "\n") {
		number, bare := i+1, strings.TrimSuffix(line, "\n")
		switch bare {
		case m.start():
			switch {
			case opened > 0:
				return Found{}, Damaged{Mark: m, Lines: fmt.Sprintf("its start at line %d is met again at line %d, before its end", opened, number)}
			case found.There:
				return Found{}, Damaged{Mark: m, Lines: fmt.Sprintf("a second block starts at line %d", number)}
			}
			opened, open = number, offset+len(line)
			found.From = offset
		case m.end():
			if opened == 0 {
				return Found{}, Damaged{Mark: m, Lines: fmt.Sprintf("its end at line %d has no start", number)}
			}
			found.There, found.Body, found.To, opened = true, text[open:offset], offset+len(line), 0
		}
		offset += len(line)
	}
	if opened > 0 {
		return Found{}, Damaged{Mark: m, Lines: fmt.Sprintf("its start at line %d never ends", opened)}
	}
	return found, nil
}

// invariant: a block is the only part of a file Spwn writes, and every byte outside its markers stays as it was. A
// body ends its last line. A block that is there is replaced only when it holds what Spwn last wrote, `wrote`, and held
// says Spwn wrote one: a block Spwn has no record of, or one the owner edited since, is his, and left. A block held
// says Spwn wrote that is no longer there was taken out by the owner, and stays out. A block that is not there and
// never was lands at the end of the file, after a line end given to a last line that had none, and its end marker
// always ends its own line, so nothing appended later is ever glued to it.
func Put(text string, m Mark, body, wrote string, held bool) (string, Outcome, error) {
	body = ended(body)
	found, err := Find(text, m)
	if err != nil {
		return text, "", err
	}
	if found.There {
		switch {
		case found.Body == body:
			return text, Already, nil
		case !held || found.Body != ended(wrote):
			return text, Owners, nil
		}
		return text[:found.From] + m.start() + "\n" + body + m.end() + "\n" + text[found.To:], Written, nil
	}
	if held {
		return text, Deleted, nil
	}
	if text != "" && !strings.HasSuffix(text, "\n") {
		text += "\n"
	}
	return text + m.start() + "\n" + body + m.end() + "\n", Written, nil
}

// invariant: a block led lands first in the file, before every line of the owner's, so what it holds is read before
// them, and only where the file holds no block of its marks: a block there, as Spwn writes it or as the owner edited
// it, is left. Taken back by Take, the file is the owner's bytes again, whole.
func Lead(text string, m Mark, body string) (string, Outcome, error) {
	body = ended(body)
	found, err := Find(text, m)
	switch {
	case err != nil:
		return text, "", err
	case found.There && found.Body == body:
		return text, Already, nil
	case found.There:
		return text, Owners, nil
	}
	return m.start() + "\n" + body + m.end() + "\n" + text, Written, nil
}

// invariant: a block is taken back only when it holds what Spwn wrote, and then its bytes alone go; a block the owner
// edited is left and said, and so is one he deleted.
func Take(text string, m Mark, wrote string) (string, Outcome, error) {
	found, err := Find(text, m)
	switch {
	case err != nil:
		return text, "", err
	case !found.There:
		return text, Absent, nil
	case found.Body != ended(wrote):
		return text, Owners, nil
	}
	return text[:found.From] + text[found.To:], Taken, nil
}

func ended(body string) string {
	if body != "" && !strings.HasSuffix(body, "\n") {
		return body + "\n"
	}
	return body
}
