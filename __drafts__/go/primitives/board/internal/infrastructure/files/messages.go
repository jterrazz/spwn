package files

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"path"
	"time"

	"spwn.sh/primitives/board/contract"
	"spwn.sh/primitives/board/internal/application/gateway"
	"spwn.sh/primitives/board/internal/domain"
)

// value: a project's board is the folder `board/` at its root, one file per
// channel, one JSON line per message.
const folder = "board"

// value: the most bytes a channel's file holds, read whole to be added to.
const most = 32 << 20

type record struct {
	Text string `json:"text"`
}

// invariant: every read and write goes through the folder of the project its
// opener hands, the one door to the files of the computer: no file of the board
// is opened here.
type Messages struct {
	Opens contract.Opens
}

func (m Messages) Append(ctx context.Context, project string, channel domain.Channel, text string) error {
	opened, err := m.open(project)
	if err != nil {
		return err
	}
	if err := opened.Make(ctx, folder); err != nil {
		return err
	}
	line, err := json.Marshal(record{Text: text})
	if err != nil {
		return err
	}
	held, err := opened.Read(ctx, name(channel), most)
	if err != nil {
		return err
	}
	added := append(bytes.Clone(held.Bytes), append(line, '\n')...)
	return opened.Write(ctx, name(channel), added, 0o644, held)
}

func (m Messages) Texts(ctx context.Context, project string, channel domain.Channel) ([]string, bool, error) {
	opened, err := m.open(project)
	if err != nil {
		return nil, false, err
	}
	held, err := opened.Read(ctx, name(channel), most)
	if err != nil || !held.There {
		return nil, false, err
	}
	var texts []string
	for decoder := json.NewDecoder(bytes.NewReader(held.Bytes)); ; {
		var line record
		if err := decoder.Decode(&line); errors.Is(err, io.EOF) {
			return texts, true, nil
		} else if err != nil {
			return nil, false, err
		}
		texts = append(texts, line.Text)
	}
}

// value: how long a follow waits before it reads its channel again; the folder of a project tells no one it changed.
const poll = 250 * time.Millisecond

func (m Messages) Changed(ctx context.Context, _ string, _ domain.Channel) error {
	wait := time.NewTimer(poll)
	defer wait.Stop()
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-wait.C:
		return nil
	}
}

func (m Messages) open(project string) (contract.Folder, error) {
	opened, there, err := m.Opens(project)
	switch {
	case err != nil:
		return nil, err
	case !there:
		return nil, gateway.ErrNoProject
	}
	return opened, nil
}

func name(channel domain.Channel) string {
	return path.Join(folder, string(channel)+".jsonl")
}
