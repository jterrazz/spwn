package folders

import (
	"context"
	"path/filepath"
	"strings"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/machine/setup/contract"
)

// value: the folders of the program's data the first run holds: the folder itself, the one of its machines and the
// one of the copies of its shared sources.
var below = []string{"", "vms", "sources"}

// value: the folders of the program's data, made below the home through the door opened on the home.
type Data struct {
	Home, Data string
	Open       func(root string) (system.Files, error)
}

// invariant: every folder is made below the home and nowhere else: a folder of data that is not below a home
// written clean refuses the run before the door is opened.
func (d Data) Planned() ([]string, error) {
	relative, err := d.relative()
	if err != nil {
		return nil, err
	}
	planned := make([]string, len(below))
	for i, leaf := range below {
		planned[i] = said(relative, leaf)
	}
	return planned, nil
}

// value: a folder below the home as a person writes it, from `~/`, so an answer names no account.
func said(relative, leaf string) string {
	return "~/" + filepath.Join(relative, leaf)
}

func (d Data) Make(ctx context.Context) ([]string, error) {
	relative, err := d.relative()
	if err != nil {
		return nil, err
	}
	home, err := d.Open(d.Home)
	if err != nil {
		return nil, err
	}
	made := make([]string, len(below))
	for i, leaf := range below {
		if err := home.Make(ctx, filepath.Join(relative, leaf)); err != nil {
			return nil, err
		}
		made[i] = said(relative, leaf)
	}
	return made, nil
}

func (d Data) relative() (string, error) {
	if d.Home == "" || d.Data == "" || !filepath.IsAbs(d.Home) {
		return "", contract.NoHome.Of(d.Home)
	}
	relative, err := filepath.Rel(d.Home, d.Data)
	if err != nil || relative == "." || relative == ".." || strings.HasPrefix(relative, "../") || filepath.IsAbs(relative) {
		return "", contract.NoHome.Of(d.Home)
	}
	return relative, nil
}
