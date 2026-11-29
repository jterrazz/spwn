package fake

import "context"

// value: histories held in memory.
type Histories map[string][][]byte

func (h Histories) Append(_ context.Context, history string, document []byte, keeps int) error {
	kept := append(h[history], document)
	h[history] = kept[max(0, len(kept)-keeps):]
	return nil
}

func (h Histories) Read(_ context.Context, history string) ([][]byte, error) {
	return h[history], nil
}
