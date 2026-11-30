package library

import (
	"context"
	"io/fs"

	"spwn.sh/core/kernel/call"
	"spwn.sh/primitives/library/contract"
	"spwn.sh/primitives/library/internal/application"
	"spwn.sh/primitives/library/internal/infrastructure/files"
	"spwn.sh/primitives/library/internal/infrastructure/git"
	"spwn.sh/primitives/library/internal/infrastructure/memory"
)

// value: what a program hands the Library: what ships with it; the folder of the project, where it lies and held by
// the door, and the door that opens a folder he names; the record of the sources this Mac follows, which the brick
// that composes the Library keeps; and git with the folder of the copies.
type Given struct {
	Shipped fs.FS
	Root    string
	Project contract.Folder
	Open    func(path string) (contract.Folder, error)
	Sources contract.Record
	Git     contract.Git
	Copies  contract.Copies
}

// invariant: the one place the Library's adapters meet its contracts; a program lists the brick by calling Compose
// with what it is given, and knows nothing else of it. The Library keeps no record: the sources it follows are kept by
// the brick that composes it, and every file it reads, his, a folder he names or a copy, is read through the door.
func Compose(given Given) []call.Handler {
	return Over(composed(given))
}

// invariant: the one read of an entry as a tree, which a brick that takes an entry that is a folder, an agent, is
// handed: its file, `<kind>/<name>.yaml`, and every file of the folder beside it, `<kind>/<name>/`, by its path in the
// source, each read through the door, so a link or a second name is refused and never read. It fails as
// `library.show` does.
func Files(given Given) func(ctx context.Context, name string) (map[string][]byte, error) {
	return composed(given).Files
}

// value: the names of every file of one kind, of every source, as `library.list` names them.
func Names(given Given) func(ctx context.Context, kind string) ([]string, error) {
	library := composed(given)
	return func(ctx context.Context, kind string) ([]string, error) {
		tree, err := library.List(ctx, contract.ListInput{Kind: kind})
		if err != nil {
			return nil, err
		}
		var names []string
		for _, source := range tree.Sources {
			for _, listed := range source.Kinds {
				for _, file := range listed.Files {
					names = append(names, file.Name)
				}
			}
		}
		return names, nil
	}
}

func composed(given Given) application.Library {
	return application.Library{
		Shipped:  given.Shipped,
		Yours:    files.Yours{Root: given.Root, Files: given.Project, Open: given.Open},
		Followed: memory.Followed{Record: given.Sources},
		Copies:   git.Copies{Git: given.Git, Copies: given.Copies, Read: func(folder contract.Folder) fs.FS { return files.Doored{Folder: folder} }},
	}
}

// value: the calls of the Library over the sources it is handed, which the proofs hand fakes.
func Over(library application.Library) []call.Handler {
	return []call.Handler{
		call.Bind(contract.List, library.List),
		call.Bind(contract.Show, library.Show),
		call.Bind(contract.New, library.New),
		call.Bind(contract.Copy, library.Copy),
		call.Bind(contract.Edit, library.Edit),
		call.Bind(contract.Validate, library.Validate),
		call.Bind(contract.SourcesOf, library.Sources),
		call.Bind(contract.Add, library.Add),
		call.Bind(contract.Remove, library.Remove),
		call.Bind(contract.Update, library.Update),
	}
}
