package files

import (
	"encoding/json"
	"errors"
	"io"
	"io/fs"
	"os"
	"path/filepath"

	"spwn.sh/primitives/board/internal/application/contract"
	"spwn.sh/primitives/board/internal/domain"
)

// value: a project's board is the folder `board/` at its root, one file per
// channel, one JSON line per message.
const folder = "board"

type record struct {
	Text string `json:"text"`
}

type Messages struct{}

func (Messages) Append(project string, channel domain.Channel, text string) error {
	root, err := open(project)
	if err != nil {
		return err
	}
	defer root.Close()
	if err := root.MkdirAll(folder, 0o755); err != nil {
		return err
	}
	line, err := json.Marshal(record{Text: text})
	if err != nil {
		return err
	}
	file, err := root.OpenFile(path(channel), os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o644)
	if err != nil {
		return err
	}
	_, err = file.Write(append(line, '\n'))
	return errors.Join(err, file.Close())
}

func (Messages) Texts(project string, channel domain.Channel) ([]string, bool, error) {
	root, err := open(project)
	if err != nil {
		return nil, false, err
	}
	defer root.Close()
	file, err := root.Open(path(channel))
	if errors.Is(err, fs.ErrNotExist) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	defer file.Close()
	var texts []string
	for decoder := json.NewDecoder(file); ; {
		var line record
		if err := decoder.Decode(&line); errors.Is(err, io.EOF) {
			return texts, true, nil
		} else if err != nil {
			return nil, false, err
		}
		texts = append(texts, line.Text)
	}
}

// invariant: every read and write stays inside the project folder.
func open(project string) (*os.Root, error) {
	root, err := os.OpenRoot(project)
	if errors.Is(err, fs.ErrNotExist) {
		return nil, contract.ErrNoProject
	}
	return root, err
}

func path(channel domain.Channel) string {
	return filepath.Join(folder, string(channel)+".jsonl")
}
