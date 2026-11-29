package mind

import (
	"archive/tar"
	"compress/gzip"
	"crypto/rand"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"strings"

	"spwn.sh/packages/platform"
)

// ErrArchiveExists is the refusal of an Export whose archive's name is
// taken in the output folder, by a file, a folder or a link.
var ErrArchiveExists = errors.New("is already there")

// Export creates a tar.gz archive of an agent's Mind directory, read
// through platform.DataFiles, so in a project no link the project holds
// is read through; the archive is written at outputPath, the caller's.
// excludeLayers allows skipping specific layers (e.g., "journal", "sessions").
//
// The archive is a new file. A name already taken is refused with
// ErrArchiveExists and left as it is: nothing is truncated, and a link at
// that name is never written through.
func Export(name string, outputPath string, excludeLayers []string) (string, error) {
	dir, err := AgentDir(name)
	if err != nil {
		return "", err
	}
	files := platform.DataFiles()
	defer files.Close()
	if _, err := files.Stat(dir); err != nil {
		return "", missing(name, err)
	}

	exclude := make(map[string]bool)
	for _, l := range excludeLayers {
		exclude[l] = true
	}

	archiveName := filepath.Join(outputPath, name+".tar.gz")
	f, err := os.OpenFile(archiveName, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o666)
	if errors.Is(err, fs.ErrExist) {
		return "", fmt.Errorf("%s %w", filepath.Base(archiveName), ErrArchiveExists)
	}
	if err != nil {
		return "", fmt.Errorf("create archive: %w", err)
	}
	err = errors.Join(writeMind(f, files, dir, exclude), f.Close())
	if err != nil {
		if rm := os.Remove(archiveName); rm != nil {
			return "", fmt.Errorf("archive: %w; the unfinished %s could not be removed: %w", err, archiveName, rm)
		}
		return "", fmt.Errorf("archive: %w", err)
	}
	return archiveName, nil
}

// value: the Mind at dir written to w as a gzipped tar, read through
// files, the layers of exclude left out. A write that fails when the tar
// or the gzip stream is closed is this function's failure like any other:
// an archive is whole only once both have closed without error.

func writeMind(w io.Writer, files platform.Files, dir string, exclude map[string]bool) error {
	gw := gzip.NewWriter(w)
	tw := tar.NewWriter(gw)
	err := files.WalkDir(dir, func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}

		relPath, err := filepath.Rel(dir, path)
		if err != nil {
			return err
		}

		topDir := strings.SplitN(relPath, string(os.PathSeparator), 2)[0]
		if exclude[topDir] && relPath != "." {
			if d.IsDir() {
				return filepath.SkipDir
			}
			return nil
		}

		info, err := d.Info()
		if err != nil {
			return err
		}
		header, err := tar.FileInfoHeader(info, "")
		if err != nil {
			return err
		}
		header.Name = relPath

		if err := tw.WriteHeader(header); err != nil {
			return err
		}

		if d.IsDir() {
			return nil
		}

		data, err := files.ReadFile(path)
		if err != nil {
			return err
		}
		_, err = tw.Write(data)
		return err
	})
	return errors.Join(err, tw.Close(), gw.Close())
}

// ArchiveRefusedCode is the code of the refusal of an archive Import will
// not extract: an entry that names a path outside the agent's folder, a
// link, a device, a FIFO, or one past the size bounds.
const ArchiveRefusedCode = "agent-archive.refused"

const (
	// value: a Mind's file (SOUL.md, a playbook, a journal day) is kilobytes; 64 MiB is far past any.
	maxImportEntry = 64 << 20
	// value: four entries at the bound; a whole Mind is a few megabytes.
	maxImportTotal = 256 << 20
)

// ErrBadArchive is the refusal of an archive Import cannot read as a
// Mind's: one that does not open, is no gzipped tar, or holds an entry
// ArchiveRefusedCode names. Any other failure of Import is not the
// archive's.
var ErrBadArchive = errors.New("not an agent's archive")

type badArchive struct{ err error }

func (e badArchive) Error() string { return e.err.Error() }

func (e badArchive) Unwrap() error { return e.err }

func (e badArchive) Is(target error) bool { return target == ErrBadArchive }

// Import extracts a tar.gz archive into a new agent's Mind directory,
// through platform.DataFiles, so in a project no link the project holds
// is written through. Every entry is checked before anything is written:
// a regular file or a folder, at a relative path that stays in the
// agent's folder, within the size bounds; any other refuses the whole
// archive with ErrBadArchive.
//
// The agent is new. A name already there, a folder, a file or a link, is
// refused with ErrExists and left as it is, and a name Import cannot tell
// is free (a link out of the project on its way) is refused with that
// cause.
//
// The archive is extracted into a folder of the import's own, beside the
// agent's (stage), and that folder is renamed to the agent's name once it
// is whole: an import that fails, or is killed, leaves no agent, and two
// imports of one name at once land one of them whole while the other is
// refused with ErrExists. An import removes only the folder it staged:
// what it did not make it never removes.
func Import(name string, archivePath string) error {
	dir, err := AgentDir(name)
	if err != nil {
		return err
	}
	entries, err := importEntries(archivePath, importBounds{entry: maxImportEntry, total: maxImportTotal})
	if err != nil {
		return badArchive{err}
	}
	files := platform.DataFiles()
	defer files.Close()
	if err := taken(files, name, dir); err != nil {
		return err
	}
	staged, err := stage(files, dir, entries)
	if err != nil {
		return fmt.Errorf("import %q: %w", name, err)
	}
	err = taken(files, name, dir)
	if err == nil {
		// hazard: a rename onto a name taken since is refused by the system, a
		// folder that holds nothing aside, which it replaces: nothing of
		// anyone's is in one.
		if err = files.Rename(staged, dir); err != nil {
			if since := taken(files, name, dir); since != nil {
				err = since
			} else {
				err = fmt.Errorf("import %q: %w", name, err)
			}
		}
	}
	if err != nil {
		if rm := files.RemoveAll(staged); rm != nil {
			return fmt.Errorf("%w; the unfinished %s could not be removed: %w", err, staged, rm)
		}
		return err
	}
	return nil
}

// value: what opens the name of the folder an import extracts into,
// beside the agent's own; platform.CheckName refuses it as an agent's, and
// List leaves it out.
const importing = ".importing-"

func taken(files platform.Files, name, dir string) error {
	if _, err := files.Lstat(dir); err == nil {
		return fmt.Errorf("agent %q %w", name, ErrExists)
	} else if !errors.Is(err, fs.ErrNotExist) {
		return fmt.Errorf("agent %q: %w", name, err)
	}
	return nil
}

// invariant: stage extracts the entries into a new folder beside dir,
// named for it and for this import alone, and answers that folder; on a
// failure it removes the folder it made.
func stage(files platform.Files, dir string, entries []importEntry) (string, error) {
	staged := filepath.Join(filepath.Dir(dir), importing+filepath.Base(dir)+"-"+rand.Text())
	if err := files.MkdirAll(staged, 0o755); err != nil {
		return "", fmt.Errorf("create agent dir: %w", err)
	}
	if err := extract(files, staged, entries); err != nil {
		if rm := files.RemoveAll(staged); rm != nil {
			return "", fmt.Errorf("%w; the unfinished %s could not be removed: %w", err, staged, rm)
		}
		return "", err
	}
	return staged, nil
}

func extract(files platform.Files, dir string, entries []importEntry) error {
	for _, e := range entries {
		target := filepath.Join(dir, e.name)
		if e.data == nil {
			if err := files.MkdirAll(target, 0o755); err != nil {
				return err
			}
			continue
		}
		if err := files.MkdirAll(filepath.Dir(target), 0o755); err != nil {
			return err
		}
		if err := files.WriteFile(target, e.data, 0o644); err != nil {
			return err
		}
	}
	return nil
}

type importEntry struct {
	name string
	data []byte
}

type importBounds struct {
	entry, total int64
}

func importEntries(archivePath string, bounds importBounds) ([]importEntry, error) {
	f, err := os.Open(archivePath)
	if err != nil {
		return nil, fmt.Errorf("open archive: %w", err)
	}
	defer f.Close()
	gr, err := gzip.NewReader(f)
	if err != nil {
		return nil, fmt.Errorf("gzip reader: %w", err)
	}
	defer gr.Close()

	var entries []importEntry
	total := int64(0)
	tr := tar.NewReader(gr)
	for {
		header, err := tr.Next()
		if err == io.EOF {
			return entries, nil
		}
		if err != nil {
			return nil, fmt.Errorf("read tar: %w", err)
		}
		refuse := func(why string) error {
			return fmt.Errorf("%s: entry %q %s", ArchiveRefusedCode, header.Name, why)
		}
		rel := filepath.Clean(filepath.FromSlash(header.Name))
		switch {
		case filepath.IsAbs(rel) || strings.HasPrefix(header.Name, "/"):
			return nil, refuse("is an absolute path")
		case slices.Contains(strings.Split(filepath.ToSlash(header.Name), "/"), ".."):
			return nil, refuse("climbs out of the agent's folder")
		}
		switch header.Typeflag {
		case tar.TypeDir:
			if rel != "." {
				entries = append(entries, importEntry{name: rel})
			}
		case tar.TypeReg:
			if header.Size > bounds.entry {
				return nil, refuse(fmt.Sprintf("is larger than %d bytes", bounds.entry))
			}
			total += header.Size
			if total > bounds.total {
				return nil, refuse(fmt.Sprintf("takes the archive past %d bytes", bounds.total))
			}
			data, err := io.ReadAll(io.LimitReader(tr, header.Size))
			if err != nil {
				return nil, fmt.Errorf("read tar: %w", err)
			}
			if data == nil {
				data = []byte{}
			}
			entries = append(entries, importEntry{name: rel, data: data})
		case tar.TypeSymlink, tar.TypeLink:
			return nil, refuse("is a link: a Mind archive holds files and folders only")
		default:
			return nil, refuse("is a device, a FIFO or another special file: a Mind archive holds files and folders only")
		}
	}
}
