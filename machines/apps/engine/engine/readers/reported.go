package readers

import "encoding/json"

func reported(raw json.RawMessage) (any, error) {
	// invariant: an Overview copied from another Mac's link is held as a
	// reported one, whatever that Mac wrote in it: the store, and so every
	// page and view drawn from it, holds no line of another Mac's to run, to
	// open or to copy here.
	var kept overviewKept
	err := json.Unmarshal(raw, &kept)
	kept.Summary = kept.Summary.Reported()
	return kept, err
}
