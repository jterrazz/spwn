package page

import (
	"encoding/json"
	"strconv"

	"spwn.sh/core/extension"
	"spwn.sh/core/machine/overview/contract"
)

// invariant: the presenter is pure: it folds what `overview.read` answered into the document of the Overview page,
// in the shape the desktop draws it, and says nothing the answer did not give. Each need is a notice in its tone, its
// words as the needs brick read them, in their rank; a need `needs fix` runs a call for carries the one button that
// asks it, by its id, and any other carries none, so nothing drawn here runs what was not read on this Mac. Then the
// line each page says of the machine; the head counts what needs the owner.
func Overview(answer json.RawMessage) (extension.Document, error) {
	var read contract.Overview
	if err := json.Unmarshal(answer, &read); err != nil {
		return extension.Document{}, err
	}
	blocks := []extension.Block{}
	for _, need := range read.Needs {
		tone := extension.Warn
		if need.Tone == "bad" {
			tone = extension.Bad
		}
		notice := extension.Notice{Title: need.Says, Detail: need.Repair, Tone: tone}
		if need.Fixes {
			notice.Action = extension.Ask{Call: "needs.fix", Label: "Fix", Target: need.ID, Asks: extension.Asks{Kind: extension.AsksNothing}, Weight: "plain"}
		}
		blocks = append(blocks, notice)
	}
	briefs := make([]extension.Brief, len(read.Lines))
	for i, line := range read.Lines {
		briefs[i] = extension.Brief{Title: line.Title, Says: line.Says}
	}
	blocks = append(blocks, extension.Briefs{Briefs: briefs, None: "No page says anything of " + read.Machine + " yet."})
	return extension.Document{Says: read.Machine + " · " + counted(len(read.Needs)), Blocks: blocks}, nil
}

func counted(needs int) string {
	switch needs {
	case 0:
		return "nothing needs you"
	case 1:
		return "1 thing needs you"
	}
	return strconv.Itoa(needs) + " things need you"
}
