package skeleton

import (
	"fmt"
	"maps"
	"slices"
	"strings"
)

// value: where the desktop app reads the question of each call that asks: one generated file of its composition.
const QuestionsFile = "app/desktop/src/composition/questions.generated.ts"

func (o Offer) refused() []string {
	if o.Refuses == nil {
		return nil
	}
	return *o.Refuses
}

// invariant: every call says what it refuses with, in the declaration of the unit that owns it: a brick holds one
// entry per call under `refuses`, an extension writes `refuses` in the entry of each command, and the entry of a call
// that refuses with nothing of its own is empty. A call that does not say is refused: a typed action shows the
// failures of its own call, and an absent list is not an empty one.
func (t Tree) refusing() []string {
	var v []string
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		if m := brick.Extension; m != nil {
			for _, c := range m.Commands {
				if c.Refuses == nil {
					v = append(v, fmt.Sprintf("%s/extension.yaml: says how %s is commanded and not what it refuses with: `refuses` is written for every call, empty for one that refuses with nothing of its own", brickPath, c.Call))
				}
			}
			continue
		}
		p := brick.Publishes
		for _, name := range slices.Concat(p.Calls, p.Owed) {
			if _, said := p.Refuses[name]; !said {
				v = append(v, fmt.Sprintf("%s/%s: declares %s and not what it refuses with: `refuses` holds one entry per call, empty for a call that refuses with nothing of its own", brickPath, brick.Declaration(), name))
			}
		}
	}
	return v
}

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

// value: the question of every call that asks, by the name of the call, whoever declares it.
func (t Tree) Questions() map[string]Question {
	questions := map[string]Question{}
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		if m := brick.Extension; m != nil {
			for _, c := range m.Commands {
				if c.Question != nil {
					questions[c.Call] = *c.Question
				}
			}
			continue
		}
		maps.Copy(questions, brick.Publishes.Questions)
	}
	return questions
}

func scriptText(text string) string {
	if strings.Contains(text, "'") {
		return `"` + strings.ReplaceAll(text, `"`, `\"`) + `"`
	}
	return "'" + text + "'"
}

// value: the file the desktop app reads the questions from, written from the declarations: a face writes no question
// of its own.
func QuestionsScript(t Tree) string {
	var b strings.Builder
	b.WriteString("import type { Question } from '@spwn/extension';\n\n")
	b.WriteString("/** The question each call that asks says before it runs, by the name of the call; written by `make skeleton-generate` from the declarations. */\n")
	b.WriteString("export const questions: Readonly<Record<string, Question>> = {\n")
	questions := t.Questions()
	for _, name := range slices.Sorted(maps.Keys(questions)) {
		question := questions[name]
		fmt.Fprintf(&b, "    '%s': {\n        detail: %s,\n        loses: %s,\n        title: %s,\n    },\n", name, scriptText(question.Detail), scriptText(question.Loses), scriptText(question.Title))
	}
	b.WriteString("};\n")
	return b.String()
}
