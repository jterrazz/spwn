package wire

import (
	"io/fs"
	"path"
	"path/filepath"
	"slices"
	"strings"
	"sync"

	"github.com/jterrazz/studio-station/apps/engine/platform/local"
)

// value: the path of every file written through a machine's files, in the
// order written.

type written struct {
	mu    sync.Mutex
	paths []string
}

func (w *written) add(p string) {
	w.mu.Lock()
	defer w.mu.Unlock()
	w.paths = append(w.paths, p)
}

func (w *written) mark() int {
	w.mu.Lock()
	defer w.mu.Unlock()
	return len(w.paths)
}

func (w *written) since(mark int) []string {
	w.mu.Lock()
	defer w.mu.Unlock()
	return slices.Clone(w.paths[mark:])
}

// invariant: a machine's files that say every file they are asked to make
// or change, by the path asked: a write, a replace, a swap, an append, a
// link made, and where a rename lands. What is read, removed or made a
// folder is not a file written.

type witnessedFS struct {
	local.FS
	seen *written
}

func (f witnessedFS) WriteFile(p string, data []byte, perm fs.FileMode) error {
	f.seen.add(p)
	return f.FS.WriteFile(p, data, perm)
}

func (f witnessedFS) Replace(p string, data []byte, perm fs.FileMode) error {
	f.seen.add(p)
	return f.FS.Replace(p, data, perm)
}

func (f witnessedFS) Swap(p string, seen local.Seen, data []byte, perm fs.FileMode) error {
	f.seen.add(p)
	return f.FS.Swap(p, seen, data, perm)
}

func (f witnessedFS) Append(p string, data []byte, perm fs.FileMode) error {
	f.seen.add(p)
	return f.FS.Append(p, data, perm)
}

func (f witnessedFS) Symlink(target, p string) error {
	f.seen.add(p)
	return f.FS.Symlink(target, p)
}

func (f witnessedFS) Rename(from, to string) error {
	f.seen.add(to)
	return f.FS.Rename(from, to)
}

// value: the files a setting's appliers write through: the machine's own,
// witnessed where a witness is given.
func (m machine) settingFiles(seen *written) local.FS {
	if seen == nil {
		return m.sys.FS
	}
	return witnessedFS{FS: m.sys.FS, seen: seen}
}

// invariant: a file written is declared when a declared path, expanded as
// Disk expands it, is that file, matches it by its wildcard, or is a link
// that leads to it; a file inside one of Machines' own folders is
// Machines' and always declared. Each other file written since the watch
// began is answered once, as a path from the home.
func (m machine) watching(seen *written) func() func(declared []string) []string {
	return func() func([]string) []string {
		from := seen.mark()
		return func(declared []string) []string {
			x := m.expander()
			held := make([]string, 0, 2*len(declared))
			for _, d := range declared {
				at := x.Expand(d)
				held = append(held, at, m.led(at))
			}
			var undeclared []string
			for _, p := range seen.since(from) {
				own := slices.ContainsFunc(stationsOwn(m.paths), func(dir string) bool { return p == dir || strings.HasPrefix(p, dir+"/") })
				named := slices.ContainsFunc(held, func(at string) bool {
					ok, _ := path.Match(at, p)
					return at == p || ok
				})
				if shown := x.Display(p); !own && !named && !slices.Contains(undeclared, shown) {
					undeclared = append(undeclared, shown)
				}
			}
			return undeclared
		}
	}
}

// value: the file a path's links lead to, the path itself when it is none;
// a chain past eight links is left where it stands.
func (m machine) led(at string) string {
	for range 8 {
		target, err := m.sys.FS.Readlink(at)
		if err != nil {
			return at
		}
		if !filepath.IsAbs(target) {
			target = filepath.Join(filepath.Dir(at), target)
		}
		at = target
	}
	return at
}
