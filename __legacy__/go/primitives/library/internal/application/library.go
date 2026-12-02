package application

import (
	"context"
	"errors"
	"io/fs"
	"slices"
	"strings"

	"spwn.sh/primitives/library/contract"
	"spwn.sh/primitives/library/internal/application/gateway"
	"spwn.sh/primitives/library/internal/domain"
)

// value: the use cases of the Library, one method per call of the contract, over its three sources: the owner's
// own files, what ships with the program, and the shared sources this Mac follows.
type Library struct {
	Shipped  fs.FS
	Yours    gateway.Yours
	Followed gateway.Followed
	Copies   gateway.Copies
}

// value: one source as a use case reads it: its name as the tree lists it, and its files.
type source struct {
	name string
	tree fs.FS
}

func (l Library) sources(ctx context.Context) ([]source, error) {
	all := []source{{name: domain.Yours, tree: l.Yours.Tree()}, {name: domain.Shipped, tree: l.Shipped}}
	followed, err := l.Followed.List(ctx)
	if err != nil {
		return nil, contract.Unkept.Because("", err)
	}
	for _, one := range followed {
		if err := recorded(one); err != nil {
			return nil, contract.Unreadable.Because(one.Name, err)
		}
		tree, err := l.Copies.Tree(one.Name, one.Folder)
		if err != nil {
			return nil, contract.Unreadable.Because(one.Name, err)
		}
		all = append(all, source{name: one.Name, tree: tree})
	}
	return all, nil
}

// invariant: a name is read in the one source it says, and in no other.
func (l Library) treeOf(ctx context.Context, name domain.Name) (fs.FS, error) {
	switch name.Source {
	case "":
		return l.Yours.Tree(), nil
	case domain.Shipped:
		return l.Shipped, nil
	}
	followed, found, err := l.Followed.Get(ctx, name.Source)
	switch {
	case err != nil:
		return nil, contract.Unkept.Because(name.Source, err)
	case !found:
		return nil, contract.NoSource.Of(name.Source)
	}
	if err := recorded(followed); err != nil {
		return nil, contract.Unreadable.Because(name.Source, err)
	}
	tree, err := l.Copies.Tree(followed.Name, followed.Folder)
	if err != nil {
		return nil, contract.Unreadable.Because(name.Source, err)
	}
	return tree, nil
}

// value: a file the name says, found in its source by its base, whatever its kind.
func (l Library) find(ctx context.Context, written string) (domain.Name, domain.Entry, []byte, error) {
	name, err := domain.Named(written)
	if err != nil {
		return domain.Name{}, domain.Entry{}, nil, err
	}
	tree, err := l.treeOf(ctx, name)
	if err != nil {
		return name, domain.Entry{}, nil, err
	}
	entries, _ := Read(tree)
	at := slices.IndexFunc(entries, func(entry domain.Entry) bool { return entry.Base == name.Base })
	if at < 0 {
		return name, domain.Entry{}, nil, contract.NoFile.Of(written)
	}
	raw, err := fs.ReadFile(tree, entries[at].File())
	if err != nil {
		return name, domain.Entry{}, nil, contract.Unreadable.Because(written, err)
	}
	return name, entries[at], raw, nil
}

func (l Library) List(ctx context.Context, in contract.ListInput) (contract.Tree, error) {
	var kind domain.Kind
	if in.Kind != "" {
		read, err := domain.KindOf(in.Kind)
		if err != nil {
			return contract.Tree{}, err
		}
		kind = read
	}
	all, err := l.sources(ctx)
	if err != nil {
		return contract.Tree{}, err
	}
	if in.Source != "" && !slices.ContainsFunc(all, func(s source) bool { return s.name == in.Source }) {
		return contract.Tree{}, contract.NoSource.Of(in.Source)
	}
	tree := contract.Tree{Sources: []contract.Source{}}
	for _, one := range all {
		if in.Source != "" && one.name != in.Source {
			continue
		}
		listed := contract.Source{Source: one.name, Kinds: []contract.Kind{}}
		entries, _ := Read(one.tree)
		for _, each := range domain.Kinds {
			if kind.Word != "" && each != kind {
				continue
			}
			files := []contract.File{}
			for _, entry := range entries {
				if entry.Kind != each {
					continue
				}
				raw, err := fs.ReadFile(one.tree, entry.File())
				if err != nil {
					return contract.Tree{}, contract.Unreadable.Because(one.name, err)
				}
				files = append(files, contract.File{Name: domain.Name{Source: sourced(one.name), Base: entry.Base}.String(), Summary: domain.Summary(raw)})
			}
			if len(files) > 0 {
				listed.Kinds = append(listed.Kinds, contract.Kind{Kind: each.Word, Files: files})
			}
		}
		tree.Sources = append(tree.Sources, listed)
	}
	return tree, nil
}

func sourced(listed string) string {
	if listed == domain.Yours {
		return ""
	}
	return listed
}

func (l Library) Show(ctx context.Context, in contract.ShowInput) (contract.Shown, error) {
	name, entry, raw, err := l.find(ctx, in.Name)
	if err != nil {
		return contract.Shown{}, err
	}
	all, err := l.sources(ctx)
	if err != nil {
		return contract.Shown{}, err
	}
	used := []string{}
	for _, one := range all {
		entries, _ := Read(one.tree)
		for _, other := range entries {
			text, err := fs.ReadFile(one.tree, other.File())
			if err != nil {
				return contract.Shown{}, contract.Unreadable.Because(one.name, err)
			}
			for _, reference := range domain.References(text) {
				if named, err := domain.Named(reference); err == nil && resolved(named, sourced(one.name)) == name {
					used = append(used, domain.Name{Source: sourced(one.name), Base: other.Base}.String())
					break
				}
			}
		}
	}
	names := domain.References(raw)
	if names == nil {
		names = []string{}
	}
	return contract.Shown{
		Name: name.String(), Source: name.Listed(), Kind: entry.Kind.Word, Path: l.where(name, entry),
		Summary: domain.Summary(raw), Names: names, UsedBy: used, Text: string(raw),
	}, nil
}

// invariant: an entry is read whole as its file and the folder beside it, each file through its source's tree: a
// folder that cannot be read, a link among them, fails the whole read, and nothing of it is answered.
func (l Library) Files(ctx context.Context, written string) (map[string][]byte, error) {
	name, entry, raw, err := l.find(ctx, written)
	if err != nil {
		return nil, err
	}
	tree, err := l.treeOf(ctx, name)
	if err != nil {
		return nil, err
	}
	read := map[string][]byte{entry.File(): raw}
	folder := entry.Kind.Folder + "/" + entry.Base
	switch _, err := fs.Stat(tree, folder); {
	case errors.Is(err, fs.ErrNotExist):
		return read, nil
	case err != nil:
		return nil, contract.Unreadable.Because(written, err)
	}
	if err := fs.WalkDir(tree, folder, func(file string, at fs.DirEntry, err error) error {
		if err != nil || at.IsDir() {
			return err
		}
		bytes, err := fs.ReadFile(tree, file)
		read[file] = bytes
		return err
	}); err != nil {
		return nil, contract.Unreadable.Because(written, err)
	}
	return read, nil
}

// invariant: a bare name a file gives names a file of the file's own source: in yours, a file of yours, never one
// that ships; a name with a source says it.
func resolved(name domain.Name, from string) domain.Name {
	if name.IsYours() {
		return domain.Name{Source: from, Base: name.Base}
	}
	return name
}

func (l Library) where(name domain.Name, entry domain.Entry) string {
	if name.IsYours() {
		return l.Yours.Where(entry.File())
	}
	return "@" + name.Source + "/" + entry.File()
}

func (l Library) New(_ context.Context, in contract.NewInput) (contract.Made, error) {
	kind, err := domain.KindOf(in.Kind)
	if err != nil {
		return contract.Made{}, err
	}
	name, err := l.yours(in.Name)
	if err != nil {
		return contract.Made{}, err
	}
	return l.create(name, domain.Entry{Kind: kind, Base: name.Base}, domain.Starter(kind))
}

func (l Library) yours(written string) (domain.Name, error) {
	name, err := domain.Named(written)
	if err != nil {
		return domain.Name{}, err
	}
	if !name.IsYours() {
		return domain.Name{}, contract.BadName.Of(written + ": a file of yours has a bare name")
	}
	return name, nil
}

// invariant: a file of his is created where nothing stands, with no other file of his under that name in any kind.
func (l Library) create(name domain.Name, entry domain.Entry, text []byte) (contract.Made, error) {
	entries, _ := Read(l.Yours.Tree())
	if slices.ContainsFunc(entries, func(held domain.Entry) bool { return held.Base == name.Base }) {
		return contract.Made{}, contract.Exists.Of(name.Base)
	}
	if err := l.Yours.Create(entry.File(), text); err != nil {
		if errors.Is(err, gateway.ErrExists) {
			return contract.Made{}, contract.Exists.Of(name.Base)
		}
		return contract.Made{}, contract.Unreadable.Because(entry.File(), err)
	}
	return contract.Made{Name: name.String(), Path: l.Yours.Where(entry.File())}, nil
}

func (l Library) Copy(ctx context.Context, in contract.CopyInput) (contract.Made, error) {
	from, entry, raw, err := l.find(ctx, in.Name)
	if err != nil {
		return contract.Made{}, err
	}
	if from.IsYours() && in.NewName == "" {
		return contract.Made{}, contract.Exists.Of(from.Base)
	}
	target := in.NewName
	if target == "" {
		target = from.Base
	}
	name, err := l.yours(target)
	if err != nil {
		return contract.Made{}, err
	}
	return l.create(name, domain.Entry{Kind: entry.Kind, Base: name.Base}, raw)
}

func (l Library) Edit(ctx context.Context, in contract.EditInput) (contract.Made, error) {
	name, err := domain.Named(in.Name)
	if err != nil {
		return contract.Made{}, err
	}
	if !name.IsYours() {
		return contract.Made{}, contract.NotYours.Of(in.Name)
	}
	_, entry, _, err := l.find(ctx, in.Name)
	if err != nil {
		return contract.Made{}, err
	}
	return contract.Made{Name: name.String(), Path: l.Yours.Where(entry.File())}, nil
}

func (l Library) Validate(ctx context.Context, in contract.ValidateInput) (contract.Validated, error) {
	var (
		tree   fs.FS
		from   = ""
		only   = ""
		within = "yours"
	)
	switch {
	case in.Name == "":
		tree = l.Yours.Tree()
	case !strings.HasPrefix(in.Name, "@") && (strings.ContainsAny(in.Name, `/\`) || strings.HasPrefix(in.Name, ".")):
		folder, err := l.Yours.Folder(in.Name)
		if err != nil {
			return contract.Validated{}, contract.Unreadable.Because(in.Name, err)
		}
		tree, within = folder, in.Name
	default:
		name, entry, _, err := l.find(ctx, in.Name)
		if err != nil {
			return contract.Validated{}, err
		}
		if tree, err = l.treeOf(ctx, name); err != nil {
			return contract.Validated{}, err
		}
		from, only, within = name.Source, entry.File(), name.Listed()
	}
	entries, faults := Read(tree)
	if only != "" {
		faults = slices.DeleteFunc(faults, func(f domain.Fault) bool { return f.File != only })
		entries = slices.DeleteFunc(entries, func(e domain.Entry) bool { return e.File() != only })
	}
	for _, entry := range entries {
		raw, err := fs.ReadFile(tree, entry.File())
		if err != nil {
			return contract.Validated{}, contract.Unreadable.Because(entry.File(), err)
		}
		for _, reference := range domain.References(raw) {
			if says := l.reaches(ctx, reference, from, tree); says != "" {
				faults = append(faults, domain.Fault{File: entry.File(), Says: says})
			}
		}
	}
	if len(faults) > 0 {
		lines := make([]string, len(faults))
		for i, fault := range faults {
			lines[i] = fault.String()
		}
		return contract.Validated{}, contract.Invalid.Of(within + "\n" + strings.Join(lines, "\n"))
	}
	return contract.Validated{Checked: len(entries)}, nil
}

// value: what is wrong with a name a file gives, read from the file's own source; empty when it names a file that
// is there.
func (l Library) reaches(ctx context.Context, reference, from string, own fs.FS) string {
	named, err := domain.Named(reference)
	if err != nil {
		return ""
	}
	target := resolved(named, from)
	tree := own
	if target.Source != from {
		read, err := l.treeOf(ctx, target)
		if err != nil {
			return "names `" + reference + "`, and this Mac follows no source `" + target.Source + "`"
		}
		tree = read
	}
	entries, _ := Read(tree)
	if !slices.ContainsFunc(entries, func(entry domain.Entry) bool { return entry.Base == target.Base }) {
		return "names `" + reference + "`, which " + domain.Name{Source: target.Source, Base: target.Base}.Listed() + " does not hold"
	}
	return ""
}
