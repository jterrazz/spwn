package page

import (
	"encoding/json"
	"strconv"
	"strings"

	"spwn.sh/core/extension"
	"spwn.sh/extensions/ports/contract"
)

// value: what each audience is called on the page, and its tone: the wider, the louder.
var audience = map[string]extension.Badge{
	contract.Local:   {Text: "This machine only", Tone: extension.Plain},
	contract.Private: {Text: "Private", Tone: extension.OK},
	contract.Public:  {Text: "Public", Tone: extension.Warn},
}

// value: who reaches a port that listens, neither shared nor declared, and its tone: one the network around reaches
// needs its owner.
var listener = map[string]extension.Badge{
	contract.Local:    {Text: "This machine only", Tone: extension.Plain},
	contract.Private:  {Text: "Private", Tone: extension.OK},
	contract.NeedsYou: {Text: "Needs you", Tone: extension.Bad},
}

// invariant: the presenter is pure: it folds what `ports.list` answered into the Ports page of one machine, one row a
// port: each share with who reaches it and its link, each port declared public with its route, each entry the
// private network did not take back yet, said public or private as it is still reached, and each other port that
// listens with who reaches it and where it listens. It asks for nothing. Its one button shares a port with the private
// network, the audience a share that names none takes, once the port is typed: the engine holds the name typed against
// the port it shares, as `--confirm` does, and no button widens a port to the internet.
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
	for _, port := range ports.Listening {
		on := make([]string, len(port.On))
		for at, address := range port.On {
			on[at] = address
			if address == "*" {
				on[at] = "every interface"
			}
		}
		rows = append(rows, []extension.Cell{
			extension.Text{Text: strconv.Itoa(port.Port)},
			listener[port.Reach],
			extension.Text{Quiet: true, Text: "listens on " + strings.Join(on, ", ")},
		})
	}
	return extension.Document{
		Says: "Who can reach each port that listens, Spwn shares or was told of. A share reaches the private network unless it names another audience.",
		Actions: []extension.Button{
			extension.Ask{Call: contract.Share.Name, Label: "Share a port", Weight: "plain", Asks: extension.Asks{Kind: extension.AsksName, Input: "port"}, Arguments: map[string]string{"machine": ports.Machine}},
		},
		Blocks: []extension.Block{extension.Table{
			Columns: []string{"Port", "Reached by", "Link"},
			None:    "Nothing is shared.",
			Rows:    rows,
		}},
	}, nil
}
