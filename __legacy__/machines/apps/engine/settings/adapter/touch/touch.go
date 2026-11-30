package touch

import (
	"context"
	"errors"
	"fmt"
	"io/fs"
	"path"
	"strings"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/settings"
	"github.com/jterrazz/studio-station/apps/engine/settings/contract"
)

type Files interface {
	Stat(path string) (fs.FileInfo, error)
	ReadFile(path string) ([]byte, error)
	WriteFile(path string, data []byte, perm fs.FileMode) error
	MkdirAll(path string, perm fs.FileMode) error
	Remove(path string) error
}

type Applier struct {
	files Files
	home  string
	// value: the folder of Machines' state holding one file per setting
	// that made its file, named for the setting, with the path it made.
	made string
}

var _ contract.Applier = (*Applier)(nil)

func New(files Files, home, made string) *Applier {
	return &Applier{files: files, home: home, made: made}
}

func (*Applier) Kind() catalog.EffectKind { return catalog.EffectTouch }

func (a *Applier) at(it catalog.Setting) (shown, full string, err error) {
	t, ok := it.Effect.(catalog.Touch)
	if !ok {
		return "", "", errors.New(it.Name + " is not a file Machines creates")
	}
	return t.Path, expand(a.home, t.Path), nil
}

func (a *Applier) Observe(_ context.Context, it catalog.Setting) (settings.Observation, error) {
	shown, full, err := a.at(it)
	if err != nil {
		return settings.Observation{}, err
	}
	o := settings.Observation{State: catalog.StateAbsent, Where: shown}
	if _, err := a.files.Stat(full); err == nil {
		o.State, o.Detail, o.Digest = catalog.StateOK, shown, "present"
		return o, nil
	}
	o.Before, o.After = []settings.KeyValue{{Key: shown, Value: "absent"}}, []settings.KeyValue{{Key: shown, Value: "present"}}
	return o, nil
}

func (a *Applier) Apply(_ context.Context, it catalog.Setting, _ map[string]string, _ settings.Write) (settings.Change, error) {
	shown, full, err := a.at(it)
	if err != nil {
		return settings.Change{}, err
	}
	// invariant: the file is made only when it is seen not there: any other
	// answer of the disk is returned, and nothing is written over a file
	// that could not be read.
	switch _, seen := a.files.Stat(full); {
	case seen == nil:
		return settings.Change{Steps: []settings.ChangeStep{{Label: shown, State: catalog.StateOK, Detail: "already there"}}}, nil
	case !errors.Is(seen, fs.ErrNotExist):
		return settings.Change{}, seen
	}
	if made := a.files.MkdirAll(path.Dir(full), 0o750); made != nil {
		return settings.Change{}, made
	}
	if made := a.files.WriteFile(full, nil, 0o600); made != nil {
		return settings.Change{}, made
	}
	if kept := a.record(it, full); kept != nil {
		_ = a.files.Remove(full)
		return settings.Change{}, fmt.Errorf("%s was not made: Machines could not record it as its own: %w", shown, kept)
	}
	return settings.Change{Steps: []settings.ChangeStep{{Label: shown, State: catalog.StateOK, Detail: "created"}}}, nil
}

func (a *Applier) record(it catalog.Setting, full string) error {
	if err := a.files.MkdirAll(a.made, 0o700); err != nil {
		return err
	}
	return a.files.WriteFile(path.Join(a.made, it.Name), []byte(full+"\n"), 0o600)
}

func (a *Applier) Undo(_ context.Context, it catalog.Setting) (settings.Change, error) {
	// invariant: off removes only a file this setting recorded as made by
	// it, and only while it is still empty; a file found there at apply,
	// or one written since, is the owner's and stays.
	shown, full, err := a.at(it)
	if err != nil {
		return settings.Change{}, err
	}
	kept := func(detail string) (settings.Change, error) {
		return settings.Change{Steps: []settings.ChangeStep{{Label: shown, State: catalog.StateOK, Detail: detail}}}, nil
	}
	held, err := a.files.ReadFile(full)
	if errors.Is(err, fs.ErrNotExist) {
		return settings.Change{}, a.forget(it)
	}
	if err != nil {
		return settings.Change{}, err
	}
	record := path.Join(a.made, it.Name)
	switch made, unread := a.files.ReadFile(record); {
	case errors.Is(unread, fs.ErrNotExist) || (unread == nil && string(made) != full+"\n"):
		return kept("yours, kept")
	case unread != nil:
		return settings.Change{}, unread
	case len(held) != 0:
		if lost := a.forget(it); lost != nil {
			return settings.Change{}, lost
		}
		return kept("yours now, kept")
	}
	if gone := a.files.Remove(full); gone != nil && !errors.Is(gone, fs.ErrNotExist) {
		return settings.Change{}, gone
	}
	if lost := a.forget(it); lost != nil {
		return settings.Change{}, lost
	}
	return kept("removed")
}

func (a *Applier) forget(it catalog.Setting) error {
	if err := a.files.Remove(path.Join(a.made, it.Name)); err != nil && !errors.Is(err, fs.ErrNotExist) {
		return err
	}
	return nil
}

func expand(home, p string) string {
	if p == "~" {
		return home
	}
	if rest, ok := strings.CutPrefix(p, "~/"); ok {
		return path.Join(home, rest)
	}
	return p
}
