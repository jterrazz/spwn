package skeleton

import (
	"fmt"
	"io/fs"
	"path"
	"regexp"
	"strings"
)

var ruleL20 = Rule{ID: "L-20", Name: "no code of the command line forms a sentence", Protects: "a sentence a person reads has one owner: the unit whose call declares the failure or the finding, or the one list of messages of the command line, where an entry holds the sentence word for word or says it is owed", Check: Tree.sentences}

var literal = regexp.MustCompile("\"(?:[^\"\\\\\n]|\\\\.)*\"|`[^`]*`")

// invariant: no code of the command line forms a sentence. A sentence a person reads has one owner: the unit whose
// call declares the failure or the finding, or the one list of messages of the command line, where an entry holds
// the sentence word for word or says it is owed.
func (t Tree) sentences() []string {
	var v []string
	for _, file := range t.files(t.face(), isGo) {
		if t.proof(file) {
			continue
		}
		raw, _ := fs.ReadFile(t.FS, file)
		for _, line := range strings.Split(string(raw), "\n") {
			if strings.HasPrefix(strings.TrimSpace(line), "//") {
				continue
			}
			for _, text := range literal.FindAllString(line, -1) {
				if sentence(text) {
					v = append(v, fmt.Sprintf("%s: says %s: no code of the command line forms a sentence; it is a failure or a finding of the unit whose call declares it, or an entry of %s", file, text, messagesFile))
				}
			}
		}
	}
	file := path.Join(t.face(), messagesFile)
	for _, message := range t.sayings().Messages {
		switch says, owed := strings.TrimSpace(message.Says) != "", strings.TrimSpace(message.Owed) != ""; {
		case !says && !owed:
			v = append(v, fmt.Sprintf("%s: the message %s holds neither the sentence it says nor, under `owed`, what it must say", file, message.ID))
		case says && owed:
			v = append(v, fmt.Sprintf("%s: the message %s holds its sentence and says it is owed", file, message.ID))
		}
	}
	for _, word := range t.sayings().Words {
		if strings.TrimSpace(word.Says) == "" || strings.TrimSpace(word.Leads) == "" {
			v = append(v, fmt.Sprintf("%s: the word %s does not hold the word it draws and what it leads", file, word.ID))
		}
	}
	return v
}
