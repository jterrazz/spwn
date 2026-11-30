package gateway

import "context"

// value: what one command run in a machine printed on each stream, and the status it ended with.
type Said struct {
	Output, Errors string
	Exit           int
}

// value: a machine's own sshd, dialed under the host key pinned for it.
type Shell interface {
	// invariant: the command is its words, each read as one word in the machine, handed input on its stdin; a command
	// that ran and failed is an answer with its status, an error is one that could not run.
	Run(ctx context.Context, words []string, input []byte) (Said, error)
	Close() error
}

// value: the way into the machines of this Mac: the print of the host key pinned for one on this Mac, empty when none
// is, and a dial of its sshd that the key of that print alone may answer.
type Guests struct {
	Pinned func(ctx context.Context, name string) (string, error)
	Dial   func(ctx context.Context, name, fingerprint string) (Shell, error)
}
