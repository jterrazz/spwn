package files

import (
	"bytes"
	"context"
	"errors"
	"path"

	"spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/failure"
)

// value: the most bytes a history's file is read at.
const mostHistory = 16 << 20

// value: the histories kept in a folder of the project, read and written through the door of its files: one file per
// history, one document per line.
type Histories struct {
	Files  contract.Files
	Folder string
}

func (h Histories) file(history string) string {
	return path.Join(h.Folder, history) + ".jsonl"
}

// invariant: a history is replaced whole, held against what was read of it, in a folder the door made below the
// project with no link followed.
func (h Histories) Append(ctx context.Context, history string, document []byte, keeps int) error {
	kept, seen, err := h.read(ctx, history)
	if err != nil {
		return err
	}
	kept = append(kept, bytes.TrimSpace(document))
	kept = kept[max(0, len(kept)-keeps):]
	file := h.file(history)
	if err := h.Files.Make(ctx, path.Dir(file)); err != nil {
		return err
	}
	return h.Files.Write(ctx, file, append(bytes.Join(kept, []byte("\n")), '\n'), 0o644, seen)
}

func (h Histories) Read(ctx context.Context, history string) ([][]byte, error) {
	kept, _, err := h.read(ctx, history)
	return kept, err
}

func (h Histories) read(ctx context.Context, history string) ([][]byte, contract.Seen, error) {
	read, err := h.Files.Read(ctx, h.file(history), mostHistory)
	var refused *failure.Error
	switch {
	case errors.As(err, &refused) && (refused.Mode.Code == contract.NoFile.Code || refused.Mode.Code == contract.NoFolder.Code):
		return nil, contract.Seen{}, nil
	case err != nil:
		return nil, contract.Seen{}, err
	}
	return bytes.Split(bytes.TrimSpace(read.Bytes), []byte("\n")), read.Seen, nil
}
