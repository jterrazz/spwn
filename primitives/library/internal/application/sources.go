package application

import (
	"context"
	"errors"
	"io/fs"
	"strings"

	"spwn.sh/primitives/library/contract"
	"spwn.sh/primitives/library/internal/application/gateway"
	"spwn.sh/primitives/library/internal/domain"
)

func (l Library) Sources(ctx context.Context, _ contract.SourcesInput) (contract.Sources, error) {
	followed, err := l.Followed.List(ctx)
	if err != nil {
		return contract.Sources{}, contract.Unkept.Because("", err)
	}
	listed := contract.Sources{Sources: []contract.Followed{}}
	for _, one := range followed {
		listed.Sources = append(listed.Sources, shown(one))
	}
	return listed, nil
}

func shown(one gateway.Source) contract.Followed {
	return contract.Followed{Name: one.Name, URL: one.Address, Folder: one.Folder, Commit: one.Commit}
}

// invariant: a source is followed only once its address is checked, its copy is whole and its folder holds the
// layout of the Library; until then nothing of it is kept in the memory. One of that name at another address is
// never written over, before git is asked or after.
func (l Library) Add(ctx context.Context, in contract.AddInput) (contract.Followed, error) {
	name, err := domain.SourceNamed(in.Name)
	if err != nil {
		return contract.Followed{}, err
	}
	address, err := domain.Addressed(in.URL)
	if err != nil {
		return contract.Followed{}, err
	}
	folder, err := domain.Inside(in.Folder)
	if err != nil {
		return contract.Followed{}, err
	}
	held, found, err := l.Followed.Get(ctx, name)
	if err != nil {
		return contract.Followed{}, contract.Unkept.Because(name, err)
	}
	if found && !domain.Address(held.Address).Same(address) {
		return contract.Followed{}, contract.Taken.Of(name)
	}
	commit, err := l.Copies.Fetch(ctx, name, address)
	if err != nil {
		return contract.Followed{}, contract.Unreachable.Because(name, err)
	}
	tree, err := l.Copies.Tree(name, folder)
	if err != nil {
		return contract.Followed{}, contract.Unreadable.Because(name, err)
	}
	if _, faults := Read(tree); len(faults) > 0 {
		lines := make([]string, len(faults))
		for i, fault := range faults {
			lines[i] = fault.String()
		}
		return contract.Followed{}, contract.Invalid.Of(name + "\n" + strings.Join(lines, "\n"))
	}
	source := gateway.Source{Name: name, Address: string(address), Folder: folder, Commit: commit}
	if err := l.Followed.Follow(ctx, source); err != nil {
		if errors.Is(err, gateway.ErrTaken) {
			return contract.Followed{}, contract.Taken.Of(name)
		}
		return contract.Followed{}, contract.Unkept.Because(name, err)
	}
	return shown(source), nil
}

func (l Library) Remove(ctx context.Context, in contract.RemoveInput) (contract.Removed, error) {
	_, found, err := l.Followed.Get(ctx, in.Name)
	switch {
	case err != nil:
		return contract.Removed{}, contract.Unkept.Because(in.Name, err)
	case !found:
		return contract.Removed{}, contract.NotFollowed.Of(in.Name)
	}
	pointed := []string{}
	tree := l.Yours.Tree()
	entries, _ := Read(tree)
	for _, entry := range entries {
		raw, err := fs.ReadFile(tree, entry.File())
		if err != nil {
			return contract.Removed{}, contract.Unreadable.Because(entry.File(), err)
		}
		for _, reference := range domain.References(raw) {
			if strings.HasPrefix(reference, "@"+in.Name+"/") {
				pointed = append(pointed, entry.Base)
				break
			}
		}
	}
	if err := l.Followed.Forget(ctx, in.Name); err != nil {
		return contract.Removed{}, contract.Unkept.Because(in.Name, err)
	}
	return contract.Removed{Name: in.Name, Pointed: pointed}, nil
}

// value: the failure of a source the record holds that `sources add` never writes.
var errRecorded = errors.New("the record holds a source `sources add` would refuse: its name, its address or its folder")

// invariant: the record is written by the brick that keeps it, and is read as anyone's: each source it answers is
// checked again as `sources add` checked it, its name, its address and its folder, before git or a copy is reached.
func recorded(one gateway.Source) error {
	if _, err := domain.SourceNamed(one.Name); err != nil {
		return errRecorded
	}
	if _, err := domain.Addressed(one.Address); err != nil {
		return errRecorded
	}
	if folder, err := domain.Inside(one.Folder); err != nil || folder != one.Folder {
		return errRecorded
	}
	return nil
}

// invariant: an update moves a source only once its copy is whole: a source git cannot reach fails at once, and its
// copy and its commit stay as they were.
func (l Library) Update(ctx context.Context, in contract.UpdateInput) (contract.Updated, error) {
	followed, err := l.Followed.List(ctx)
	if err != nil {
		return contract.Updated{}, contract.Unkept.Because("", err)
	}
	if in.Name != "" {
		var only []gateway.Source
		for _, one := range followed {
			if one.Name == in.Name {
				only = append(only, one)
			}
		}
		if len(only) == 0 {
			return contract.Updated{}, contract.NotFollowed.Of(in.Name)
		}
		followed = only
	}
	for _, one := range followed {
		if err := recorded(one); err != nil {
			return contract.Updated{}, contract.Unkept.Because(one.Name, err)
		}
	}
	updated := contract.Updated{Sources: []contract.Moved{}}
	for _, one := range followed {
		commit, err := l.Copies.Fetch(ctx, one.Name, domain.Address(one.Address))
		if err != nil {
			return contract.Updated{}, contract.Unreachable.Because(one.Name, err)
		}
		changed, err := l.Copies.Changed(ctx, one.Name, one.Commit, commit)
		if err != nil {
			return contract.Updated{}, contract.Unreachable.Because(one.Name, err)
		}
		moved := one
		moved.Commit = commit
		if err := l.Followed.Follow(ctx, moved); err != nil {
			return contract.Updated{}, contract.Unkept.Because(one.Name, err)
		}
		updated.Sources = append(updated.Sources, contract.Moved{Name: one.Name, From: one.Commit, To: commit, Changed: changed})
	}
	return updated, nil
}
