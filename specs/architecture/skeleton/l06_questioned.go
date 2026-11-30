package skeleton

import (
	"fmt"
	"maps"
	"slices"
	"strings"
)

var ruleL06 = Rule{ID: "L-06", Name: "a call that asks declares its question", Protects: "the words a person reads before saying yes or typing a name have one owner, the declaration of the call: its title, what the call does and what is lost; a document of a page says only that its button asks, a face reads the question from the declarations, and a call that asks nothing says none", Check: Tree.questioned}

// value: what is wrong between a call and its question, in words that follow the name of the call: a call that asks
// says a question, what it does and what is lost, and a call that asks nothing says none.
func questionFault(asks bool, question *Question) string {
	switch {
	case !asks && question != nil:
		return "says a question and asks nothing: a question is said by a call marked `confirms` or `names`"
	case !asks:
		return ""
	case question == nil:
		return "asks before it runs and does not say its question: `question` holds its `title`, its `detail` and what it `loses`"
	case !strings.HasSuffix(question.Title, "?") || len(question.Title) < 2:
		return "asks before it runs, and the title of its question is no question: it ends with a question mark"
	case strings.TrimSpace(question.Detail) == "":
		return "asks before it runs and its question has no `detail`: what the call does, in one sentence"
	case strings.TrimSpace(question.Loses) == "":
		return "asks before it runs and its question does not say what it `loses`: what is gone once the call ran"
	}
	return ""
}

// invariant: a call that asks declares its question. The words a person reads before saying yes, or before typing a
// name, have one owner, the declaration of the call: its title, what the call does, and what is lost. A document of a
// page says only that its button asks, so every face reads the same question, and a call that asks nothing says none.
func (t Tree) questioned() []string {
	var v []string
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		if m := brick.Extension; m != nil {
			for _, c := range m.Commands {
				if fault := questionFault(c.Confirms || c.Names, c.Question); fault != "" {
					v = append(v, fmt.Sprintf("%s/extension.yaml: %s %s", brickPath, c.Call, fault))
				}
			}
			continue
		}
		declaration := brickPath + "/" + brick.Declaration()
		p := brick.Publishes
		all := slices.Concat(p.Calls, p.Owed)
		asking := slices.Concat(p.Confirms, p.Names)
		for _, name := range all {
			var question *Question
			if said, declared := p.Questions[name]; declared {
				question = &said
			}
			if fault := questionFault(slices.Contains(asking, name), question); fault != "" {
				v = append(v, fmt.Sprintf("%s: %s %s", declaration, name, fault))
			}
		}
		for _, name := range slices.Sorted(maps.Keys(p.Questions)) {
			if !slices.Contains(all, name) {
				v = append(v, fmt.Sprintf("%s: says the question of %s, and does not declare it", declaration, name))
			}
		}
	}
	return v
}
