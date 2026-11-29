package files

import (
	"bytes"
	"context"
	"errors"
	"os"
	"path/filepath"
)

// value: the histories kept in a folder of the project: one file per history, one document per line.
type Histories struct {
	Root string
}

func (h Histories) file(history string) string {
	return filepath.Join(h.Root, filepath.FromSlash(history)+".jsonl")
}

func (h Histories) Append(ctx context.Context, history string, document []byte, keeps int) error {
	kept, err := h.Read(ctx, history)
	if err != nil {
		return err
	}
	kept = append(kept, bytes.TrimSpace(document))
	kept = kept[max(0, len(kept)-keeps):]
	file := h.file(history)
	if err := os.MkdirAll(filepath.Dir(file), 0o755); err != nil {
		return err
	}
	return os.WriteFile(file, append(bytes.Join(kept, []byte("\n")), '\n'), 0o644)
}

func (h Histories) Read(_ context.Context, history string) ([][]byte, error) {
	raw, err := os.ReadFile(h.file(history))
	switch {
	case errors.Is(err, os.ErrNotExist):
		return nil, nil
	case err != nil:
		return nil, err
	}
	return bytes.Split(bytes.TrimSpace(raw), []byte("\n")), nil
}
