package git

import (
	"context"
	"errors"
	"fmt"
	"io/fs"
	"path"
	"path/filepath"

	"spwn.sh/primitives/library/contract"
	"spwn.sh/primitives/library/internal/application/gateway"
	"spwn.sh/primitives/library/internal/domain"
)

// value: the copies of the shared sources, one folder each under the folder of the copies, made and moved by git and
// read through the door, as the composition hands a folder to be read.
type Copies struct {
	Git    contract.Git
	Copies contract.Copies
	Read   func(contract.Folder) fs.FS
}

// value: the failure of a name that would lay a copy anywhere but in its own folder right under the folder of the copies.
var errOutside = errors.New("a copy lies in its own folder, right under the folder of the copies")

// invariant: a copy lies in its own folder right under the folder of the copies, and nowhere else: a name that would
// reach another folder, `..`, `.`, a separator, is refused before git or the door is reached.
func (c Copies) at(name string) (string, error) {
	copy := filepath.Join(c.Copies.At, name)
	if name == "" || filepath.Base(copy) != name || filepath.Dir(copy) != filepath.Clean(c.Copies.At) {
		return "", fmt.Errorf("%s: %w", name, errOutside)
	}
	return copy, nil
}

// invariant: a copy is cloned once, then fetched from the address it is followed at, and its files are laid only once
// the commit is whole in it: a fetch that fails is ErrUnreachable, and the copy stays at the commit it stood at.
func (c Copies) Fetch(ctx context.Context, name string, address domain.Address) (string, error) {
	copy, err := c.at(name)
	if err != nil {
		return "", err
	}
	if _, err := c.Copies.Open(copy); errors.Is(err, contract.ErrNoFolder) {
		if err := c.Git.Clone(ctx, string(address), copy); err != nil {
			return "", fmt.Errorf("%w: %w", gateway.ErrUnreachable, err)
		}
	} else if err != nil {
		return "", err
	}
	commit, err := c.Git.Fetch(ctx, string(address), copy)
	if err != nil {
		return "", fmt.Errorf("%w: %w", gateway.ErrUnreachable, err)
	}
	if err := c.Git.Checkout(ctx, copy, commit); err != nil {
		return "", err
	}
	return commit, nil
}

func (c Copies) Changed(ctx context.Context, name, from, to string) ([]string, error) {
	if from == to {
		return []string{}, nil
	}
	copy, err := c.at(name)
	if err != nil {
		return nil, err
	}
	return c.Git.Changed(ctx, copy, from, to)
}

// invariant: a copy is read through the door below its own folder: a link inside it, to a file outside or in, is
// refused and never read.
func (c Copies) Tree(name, folder string) (fs.FS, error) {
	copy, err := c.at(name)
	if err != nil {
		return nil, err
	}
	opened, err := c.Copies.Open(copy)
	if errors.Is(err, contract.ErrNoFolder) {
		return nil, fs.ErrNotExist
	}
	if err != nil {
		return nil, err
	}
	tree := c.Read(opened)
	if folder == "" {
		return tree, nil
	}
	return fs.Sub(tree, path.Clean(folder))
}
