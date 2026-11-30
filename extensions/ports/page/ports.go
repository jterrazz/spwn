package page

import (
	"encoding/json"
	"strconv"

	"spwn.sh/core/extension"
	"spwn.sh/extensions/ports/contract"
)

// value: what each audience is called on the page, and its tone: the wider, the louder.
var audience = map[string]extension.Badge{
	contract.Local:   {Text: "This machine only", Tone: extension.Plain},
	contract.Private: {Text: "Private", Tone: extension.OK},
	contract.Public:  {Text: "Public", Tone: extension.Warn},
}

// invariant: the presenter is pure: it folds what `ports.list` answered into the Ports page of one machine, one row a
// port: each share with who reaches it and its link, each port declared public with its route, and each entry the
// private network did not take back yet, said public or private as it is still reached. It asks for nothing.
func Ports(answer json.RawMessage) (extension.Document, error) {
	var ports contract.Ports
	if err := json.Unmarshal(answer, &ports); err != nil {
		return extension.Document{}, err
	}
	rows := [][]extension.Cell{}
	for _, share := range ports.Shares {
		rows = append(rows, []extension.Cell{
			extension.Text{Text: strconv.Itoa(share.Port)},
			audience[share.To],
			extension.Text{Quiet: true, Text: share.Link},
		})
	}
	for _, declared := range ports.Declared {
		rows = append(rows, []extension.Cell{
			extension.Text{Text: strconv.Itoa(declared.Port)},
			extension.Badge{Text: "Public · declared", Tone: extension.Warn},
			extension.Text{Quiet: true, Text: declared.Via + " " + declared.URL},
		})
	}
	for _, owed := range ports.Owed {
		rows = append(rows, []extension.Cell{
			extension.Text{Text: strconv.Itoa(owed.Port)},
			extension.Badge{Text: audience[owed.To].Text + " · still served", Tone: extension.Warn},
			extension.Text{Quiet: true, Text: "taken back at the next beat, on " + strconv.Itoa(owed.Served)},
		})
	}
	return extension.Document{
		Says: "Who can reach each port Spwn shares or was told of. A share reaches the private network unless it names another audience.",
		Blocks: []extension.Block{extension.Table{
			Columns: []string{"Port", "Reached by", "Link"},
			None:    "Nothing is shared.",
			Rows:    rows,
		}},
	}, nil
}
