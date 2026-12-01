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

// invariant: a name is the released Spwn's when its command line lists a machine of this Mac under it, in any case:
// what it answers says so, naming the released Spwn. A list that cannot be read answers its error, never a name free;
// a Mac the released Spwn is not installed on lists no machine.
func (n Names) Holds(ctx context.Context, name string) (string, error) {
	if n.Host == nil {
		return "", errors.New("the engine reads no list of the released Spwn's machines")
	}
	fleet, err := n.Host.Machines(ctx)
	if err != nil {
		return "", fmt.Errorf("the machines of the released Spwn were not listed: %w", err)
	}
	for _, machine := range fleet {
		if strings.EqualFold(machine.Name, name) {
			return "the released Spwn runs a machine of that name on this Mac", nil
		}
	}
	return "", nil
}
