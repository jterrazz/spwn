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
	blocks := noticed(read.Needs, "")
	briefs := make([]extension.Brief, len(read.Lines))
	for i, line := range read.Lines {
		briefs[i] = extension.Brief{Title: line.Title, Says: line.Says}
	}
	blocks = append(blocks, extension.Briefs{Briefs: briefs, None: "No page says anything of " + read.Machine + " yet."})
	return extension.Document{Says: read.Machine + " · " + counted(len(read.Needs)), Blocks: blocks}, nil
}

// value: the one act of the page: the call `needs fix` runs, by the id of a need.
const Fix = "needs.fix"

// value: the words of the scope that holds every machine, as the page says it.
const everyLabel = "All machines"

// invariant: the Overview of every machine folds each row of the scope, in its order: each need of a machine read is
// a notice under its machine's name, in its tone and rank, with the one button `needs fix` of a need this Mac fixes;
// then the table "Machines", one row per machine: its count of needs, or, for a machine that could not be read, why,
// marked "Not read" and never counted as needing nothing. The head counts the needs of the machines read.
func Every(scoped json.RawMessage) (extension.Document, error) {
	var read extension.Scoped[contract.Overview]
	if err := json.Unmarshal(scoped, &read); err != nil {
		return extension.Document{}, err
	}
	notices := []extension.Block{}
	rows := [][]extension.Cell{}
	needs := 0
	for _, row := range read.Rows {
		machine := extension.Named{Label: row.Target, Mark: "blue", Opens: extension.MachinePlace(row.Target)}
		if row.Answer == nil {
			why := "not read"
			if row.Missed != nil {
				why = row.Missed.Why
			}
			rows = append(rows, []extension.Cell{machine, extension.Text{Quiet: true, Text: why}, extension.Badge{Tone: extension.Warn, Text: "Not read"}})
			continue
		}
		notices = append(notices, noticed(row.Answer.Needs, row.Target+" · ")...)
		needs += len(row.Answer.Needs)
		tone, badge := extension.OK, "Fine"
		if len(row.Answer.Needs) > 0 {
			tone, badge = extension.Warn, "Needs you"
		}
		rows = append(rows, []extension.Cell{machine, extension.Text{Text: counted(len(row.Answer.Needs))}, extension.Badge{Tone: tone, Text: badge}})
	}
	scope := everyLabel
	if read.Scope != extension.Everywhere {
		scope = read.Scope
	}
	blocks := append(notices, extension.Table{Title: "Machines", Columns: []string{"Machine", "Needs", "State"}, None: "No machine is listed.", Rows: rows})
	return extension.Document{Says: scope + " · " + counted(needs), Blocks: blocks}, nil
}

// value: each need a notice in its tone, its title the need's words after `before`.
func noticed(needs []contract.Need, before string) []extension.Block {
	blocks := make([]extension.Block, 0, len(needs))
	for _, need := range needs {
		tone := extension.Warn
		if need.Tone == "bad" {
			tone = extension.Bad
		}
		notice := extension.Notice{Title: before + need.Says, Detail: need.Repair, Tone: tone}
		if need.Fixes {
			notice.Action = extension.Ask{Call: Fix, Label: "Fix", Target: need.ID, Asks: extension.Asks{Kind: extension.AsksNothing}, Weight: "plain"}
		}
		blocks = append(blocks, notice)
	}
	return blocks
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
