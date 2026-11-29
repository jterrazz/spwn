package contract

import "context"

// value: where the histories of the parts of the program are kept, whatever the place. A history is named by the
// part that declared it, the machine it is of, and its own name.
type Histories interface {
	// invariant: a document is added last, and the history never holds more than keeps: the oldest go first.
	Append(ctx context.Context, history string, document []byte, keeps int) error
	// invariant: the documents in the order they were added; a history nothing was added to is empty.
	Read(ctx context.Context, history string) ([][]byte, error)
}
