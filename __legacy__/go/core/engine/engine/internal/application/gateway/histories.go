package gateway

import "context"

// value: where the histories of the parts of the program are kept, whatever the place. A history is named
// `<part>.<history>`, and each machine has its own.
type Histories interface {
	// invariant: a document is added last, and the history never holds more than keeps: the oldest go first.
	Append(ctx context.Context, history, machine string, document []byte, keeps int) error
	// invariant: the documents in the order they were added; a history nothing was added to is empty.
	Read(ctx context.Context, history, machine string) ([][]byte, error)
}
