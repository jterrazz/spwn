package page

import (
	"encoding/json"

	"spwn.sh/core/extension"
	"spwn.sh/extensions/storage/contract"
)

// invariant: the presenter is pure: it folds what `storage.show` answered into the document of the page, and says
// nothing the answer did not give. Whether a disk is nearly full is the check's to say, never a tile's.
func Storage(answer json.RawMessage) (extension.Document, error) {
	var usage contract.Usage
	if err := json.Unmarshal(answer, &usage); err != nil {
		return extension.Document{}, err
	}
	megabytes := func(value int) extension.Reading {
		return extension.Measured{Amount: extension.Quantity{Value: float64(value), Unit: extension.Megabytes}}
	}
	return extension.Document{
		Says: "What a machine keeps, and what it can free.",
		Actions: []extension.Button{
			extension.Ask{Call: contract.Free.Name, Label: "Free space", Weight: "primary", Asks: extension.Asks{Kind: extension.AsksYes}, Target: usage.Machine},
		},
		Blocks: []extension.Block{
			extension.Tiles{Tiles: []extension.Tile{
				{Title: "Used", Line: "on its own disk", Reads: megabytes(usage.Used)},
				{Title: "Free", Line: "on its own disk", Reads: megabytes(usage.Free)},
				{Title: "Images", Line: "kept by the host for it", Reads: megabytes(usage.Images)},
			}},
		},
	}, nil
}
