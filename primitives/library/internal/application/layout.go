package application

import (
	"cmp"
	"fmt"
	"io/fs"
	"slices"
	"strings"

	"spwn.sh/primitives/library/internal/domain"
)

// invariant: the one layout of every source: a folder per kind at its root, one file per thing in it, a folder
// beside a file only to carry its files, and the README of each folder. A source is read whole: every fault of it is
// said, by file, and only the entries that lie where the layout puts them are answered.
func Read(tree fs.FS) ([]domain.Entry, []domain.Fault) {
	var (
		entries []domain.Entry
		faults  []domain.Fault
	)
	roots, err := fs.ReadDir(tree, ".")
	if err != nil {
		return nil, []domain.Fault{{File: ".", Says: "the folder cannot be read: " + err.Error()}}
	}
	for _, root := range roots {
		switch {
		case strings.HasPrefix(root.Name(), "."), !root.IsDir() && (root.Name() == "README.md" || strings.HasPrefix(root.Name(), "LICENSE")):
		case !root.IsDir():
			faults = append(faults, domain.Fault{File: root.Name(), Says: "a file of the Library lies in the folder of its kind, `<kind>/<name>.yaml`"})
		default:
			kind, err := domain.KindOf(root.Name())
			if err != nil {
				faults = append(faults, domain.Fault{File: root.Name() + "/", Says: folderFault(root.Name())})
				continue
			}
			found, wrong := readKind(tree, kind)
			entries, faults = append(entries, found...), append(faults, wrong...)
		}
	}
	slices.SortFunc(faults, func(a, b domain.Fault) int {
		return cmp.Or(strings.Compare(a.File, b.File), strings.Compare(a.Says, b.Says))
	})
	return entries, faults
}

func folderFault(folder string) string {
	if said, isRetired := domain.Retired[folder]; isRetired {
		return "is no kind now: " + said
	}
	words := make([]string, len(domain.Kinds))
	for i, kind := range domain.Kinds {
		words[i] = kind.Folder
	}
	return "is no kind of the Library; its folders are " + strings.Join(words, ", ")
}

func readKind(tree fs.FS, kind domain.Kind) ([]domain.Entry, []domain.Fault) {
	var (
		entries []domain.Entry
		faults  []domain.Fault
	)
	files, err := fs.ReadDir(tree, kind.Folder)
	if err != nil {
		return nil, []domain.Fault{{File: kind.Folder + "/", Says: "the folder cannot be read: " + err.Error()}}
	}
	for _, file := range files {
		name, isDocument := strings.CutSuffix(file.Name(), ".yaml")
		at := kind.Folder + "/" + file.Name()
		switch {
		case file.IsDir():
			if _, err := fs.Stat(tree, at+".yaml"); err != nil {
				faults = append(faults, domain.Fault{File: at + "/", Says: fmt.Sprintf("an entry is one file, `%s/<name>.yaml`; a folder only carries the files of the entry named like it", kind.Folder)})
			}
		case file.Name() == "README.md", strings.HasPrefix(file.Name(), "."):
		case !isDocument:
			faults = append(faults, domain.Fault{File: at, Says: "a kind holds its files, `<name>.yaml`, and its README alone"})
		case !domain.IsBase(name):
			faults = append(faults, domain.Fault{File: at, Says: "its name is not lowercase letters, digits, dots and dashes"})
		default:
			entry := domain.Entry{Kind: kind, Base: name}
			raw, err := fs.ReadFile(tree, at)
			if err != nil {
				faults = append(faults, domain.Fault{File: at, Says: "it cannot be read: " + err.Error()})
				continue
			}
			said := domain.Judged(kind, raw)
			for _, says := range said {
				faults = append(faults, domain.Fault{File: at, Says: says})
			}
			entries = append(entries, entry)
		}
	}
	return entries, faults
}
