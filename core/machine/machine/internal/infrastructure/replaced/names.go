package replaced

import (
	"context"
	"errors"
	"fmt"
	"strings"
)

// value: the names the released Spwn holds on this Mac: the machines of this Mac its command line lists, as the host
// lists them.
type Names struct {
	Host *Host
}

// value: why a machine the released Spwn lists under a name Spwn Next's own words refuse is shown and never acted on.
const Unnamed = "its name is not one Spwn Next takes, so it is shown here and only the released Spwn acts on it"

// value: why a name is the released Spwn's, as a refusal says it.
const runs = "the released Spwn runs a machine of that name on this Mac"

// invariant: a name is the released Spwn's when its command line lists a machine of this Mac under it, in any case,
// a name the engine's own words would refuse included: what it answers says so, naming the released Spwn. A list that
// cannot be read answers its error, never a name free; a Mac the released Spwn is not installed on lists no machine.
func (n Names) Holds(ctx context.Context, name string) (string, error) {
	if n.Host == nil {
		return "", errors.New("the engine reads no list of the released Spwn's machines")
	}
	listed, err := n.Host.Listed(ctx)
	if err != nil {
		return "", fmt.Errorf("the machines of the released Spwn were not listed: %w", err)
	}
	for _, held := range listed {
		if strings.EqualFold(held, name) {
			return runs, nil
		}
	}
	return "", nil
}
