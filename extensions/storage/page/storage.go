package page

import (
	"encoding/json"
	"fmt"
	"math"
	"slices"
	"strings"

	"spwn.sh/core/extension"
	"spwn.sh/extensions/storage/contract"
)

// invariant: the presenter is pure: it folds what `storage.show` answered into the document of the Storage page as
// the accepted target draws it, in gigabytes: the machine's own disk cut in what was read of it, then what can be
// rebuilt, by plugin. The images the host keeps are on the host's disk, not this one, so they are no share of it. It says nothing the answer did not give: what no read sorted is said so, never named as anyone's, and a
// folder that could not be read or was too slow to size is named under the table, by why, never sized. Whether a disk is nearly full is the check's
// to say, never a share's. Free asks a yes; a move takes what nothing rebuilds, so it asks the plugin's name typed,
// which the engine holds against the plugin it moves, as `--confirm` does. A page offers two next steps at most, so an
// erase is the act of a row: since it takes what nothing rebuilds, it is offered in a table of its own that says so,
// never among what can be rebuilt, for each plugin of the answer whose keeps an erase knows, made on that plugin, whose
// name is typed again. A row frees no plugin alone, since `storage free` frees every cache of the machine, so its
// Free waits.
func Storage(answer json.RawMessage) (extension.Document, error) {
	var usage contract.Usage
	if err := json.Unmarshal(answer, &usage); err != nil {
		return extension.Document{}, err
	}
	caches := 0
	rows := make([][]extension.Cell, len(usage.Rebuilt))
	var kept [][]extension.Cell
	for i, cache := range usage.Rebuilt {
		caches += cache.Size
		rows[i] = []extension.Cell{
			extension.Named{Label: cache.Plugin, Mark: "plugin"},
			extension.Text{Quiet: true, Text: cache.Goes},
			extension.Amount{Amount: gigabytes(cache.Size)},
			extension.Pressed{Action: extension.Ask{Call: contract.Free.Name, Label: "Free", Weight: "plain", Asks: extension.Asks{Kind: extension.AsksYes}, Waits: "Waits for storage free to free one plugin alone."}},
		}
		if slices.ContainsFunc(contract.Keeps, func(k contract.Kept) bool { return k.Plugin == cache.Plugin }) {
			kept = append(kept, []extension.Cell{
				extension.Named{Label: cache.Plugin, Mark: "plugin"},
				extension.Text{Quiet: true, Text: contract.Listed(cache.Plugin)},
				extension.Pressed{Action: extension.Ask{Call: contract.Erase.Name, Label: "Erase data", Weight: "danger", Asks: extension.Asks{Kind: extension.AsksName, Input: "plugin"}, Arguments: map[string]string{"machine": usage.Machine}, Target: cache.Plugin}},
			})
		}
	}
	aside := "by plugin · nothing of yours is lost"
	for _, why := range []string{contract.CouldNotRead, contract.TooSlow} {
		var folders []string
		for _, unread := range usage.Unread {
			if unread.Why == why {
				folders = append(folders, unread.Folder)
			}
		}
		if len(folders) > 0 {
			aside += " · " + said[why] + ": " + strings.Join(folders, ", ")
		}
	}
	return extension.Document{
		Says: fmt.Sprintf("%s · %s GB used of %s GB", usage.Machine, figure(usage.Used), figure(usage.Used+usage.Free)),
		Actions: []extension.Button{
			extension.Ask{Call: contract.Free.Name, Label: "Free " + figure(caches) + " GB", Weight: "primary", Asks: extension.Asks{Kind: extension.AsksYes}, Target: usage.Machine},
			extension.Ask{Call: contract.Move.Name, Label: "Move a folder", Weight: "plain", Asks: extension.Asks{Kind: extension.AsksName, Input: "plugin"}, Arguments: map[string]string{"machine": usage.Machine}},
		},
		Blocks: []extension.Block{
			extension.Shares{
				Parts: []extension.Share{
					{Label: "Caches", Amount: gigabytes(caches)},
					{Label: "Not sorted yet", Amount: gigabytes(max(usage.Used-caches, 0))},
				},
				Rest: extension.Share{Label: "Free", Amount: gigabytes(usage.Free)},
			},
			extension.Table{
				Title:   "Can be rebuilt",
				Aside:   extension.Text{Quiet: true, Text: aside},
				Columns: []string{"Plugin", "What goes", "Size", ""},
				None:    "Nothing can be rebuilt.",
				Rows:    rows,
			},
			extension.Table{
				Title:   "Erased for good",
				Aside:   extension.Text{Quiet: true, Text: "what a plugin keeps in the home · nothing rebuilds it"},
				Columns: []string{"Plugin", "What goes", ""},
				None:    "Nothing to erase.",
				Rows:    kept,
			},
		},
	}, nil
}

// value: what the page says before the folders that were not sized, by why.
var said = map[string]string{contract.CouldNotRead: "not read", contract.TooSlow: "too slow to size"}

// value: megabytes as the page says them, in gigabytes to a tenth.
func gigabytes(megabytes int) extension.Quantity {
	return extension.Quantity{Value: tenths(megabytes), Unit: extension.Gigabytes}
}

func tenths(megabytes int) float64 {
	return math.Round(float64(megabytes)/1024*10) / 10
}

func figure(megabytes int) string {
	return fmt.Sprintf("%g", tenths(megabytes))
}
