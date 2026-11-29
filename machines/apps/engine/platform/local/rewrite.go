package local

import (
	"bytes"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"syscall"
)

// value: how many links a rewrite follows to the file they name before it
// gives up, as the kernel's own bound on a path does.
const linkHops = 32

type Rewritable interface {
	// value: what a rewrite asks of a disk: the file read, a link read,
	// and the whole-file replace.
	ReadFile(path string) ([]byte, error)
	Readlink(path string) (string, error)
	Replace(path string, data []byte, perm fs.FileMode) error
}

func Rewrite(files Rewritable, at string, perm fs.FileMode, edit func(old []byte) (data []byte, write bool, err error)) error {
	// invariant: Rewrite takes no lock: its caller holds the one lock every
	// writer of that file takes, from its read to its write, or two writers
	// at once each write the text they read and one drops the other's change.
	// invariant: edit gets the bytes of the file the path names, a link
	// followed to its target (nil when there is none), and what it answers
	// replaces that target whole (FS.Replace), so a link stays a link.
	// Nothing is written when edit answers write false. A file not there
	// yet is made with perm; one there keeps its own mode.
	target, err := linkTarget(files, at)
	if err != nil {
		return err
	}
	old, err := files.ReadFile(target)
	if err != nil && !errors.Is(err, fs.ErrNotExist) {
		return err
	}
	data, write, err := edit(old)
	if err != nil || !write {
		return err
	}
	return files.Replace(target, data, perm)
}

// value: how a replace pushes a file, then its folder, to the disk itself:
// (*os.File).Sync, which is fcntl(F_FULLFSYNC) on darwin (Go's
// internal/poll, fsync where the volume refuses it) and fsync(2) elsewhere;
// and how a swap lands a file seen not there, os.Link.
type durable struct {
	sync func(*os.File) error
	link func(oldname, newname string) error
	// value: the folder of Machines' own, this user's, where a file's old
	// bytes are kept while it is written where it stands and its own
	// folder takes no new file; empty where there is none.
	kept string
}

// invariant: a replace lands at once and survives a power cut: the data is
// written to a file of its own in the target's folder, given the target's
// mode, uid and gid, synced, closed, renamed over the target, and the
// folder synced, so a reader, a crash or a full disk sees the old file or
// the new one, never half of one. A file that is not there yet is made
// with perm.
//
// invariant: three targets are never renamed over, and are written where
// they stand instead (through): a file of more than one name, whose other
// names a rename would leave on the old bytes; a file in a folder that
// takes no new file; a file whose owner a new file cannot be given.
func (d durable) replace(path string, data []byte, perm fs.FileMode) error {
	was, err := os.Stat(path)
	switch {
	case err == nil:
		if st, ok := was.Sys().(*syscall.Stat_t); ok && st.Nlink > 1 {
			return d.through(path, data)
		}
		perm = was.Mode().Perm()
	case !errors.Is(err, fs.ErrNotExist):
		return err
	}
	dir := filepath.Dir(path)
	tmp, err := os.CreateTemp(dir, "."+strings.TrimPrefix(filepath.Base(path), ".")+".*.station")
	if errors.Is(err, fs.ErrPermission) && was != nil {
		return d.through(path, data)
	}
	if err != nil {
		return err
	}
	err = d.fill(tmp, data, perm, was)
	if err == nil {
		err = os.Rename(tmp.Name(), path)
	}
	if err != nil {
		_ = os.Remove(tmp.Name())
		if errors.Is(err, errOwner) {
			return d.through(path, data)
		}
		return err
	}
	return d.syncFolder(dir)
}

// invariant: a file written where it stands is never left cut: its old
// bytes are first saved whole and synced in a file beside it (save), the
// file is then written through its inode and synced, and the saved file
// is removed last. A write that fails puts the old bytes back from memory,
// and a file that could not be put back either is named with the saved
// file, which still holds them. A crash in between leaves the saved file.
func (d durable) through(path string, data []byte) error {
	old, err := os.ReadFile(path) //nolint:gosec // outside: the file the caller names, there already.
	if err != nil {
		return err
	}
	saved, err := d.save(path, old)
	if err != nil {
		return err
	}
	err = d.overwrite(path, data)
	if err == nil {
		return os.Remove(saved)
	}
	now, unread := os.ReadFile(path) //nolint:gosec // outside: the same file.
	if unread != nil || !bytes.Equal(now, old) {
		if back := d.overwrite(path, old); back != nil {
			return fmt.Errorf("%s could not be written, nor put back as it was (%w): what it held is kept in %s: %w", path, back, saved, err)
		}
	}
	_ = os.Remove(saved)
	return err
}

// invariant: the old bytes are saved beside the file, or, where its folder
// takes no new file, in Machines' own folder (kept); the saved file is this
// user's, 0600. With neither, nothing is written and the file is refused.
func (d durable) save(path string, old []byte) (string, error) {
	pattern := "." + strings.TrimPrefix(filepath.Base(path), ".") + ".*.station-kept"
	f, err := os.CreateTemp(filepath.Dir(path), pattern)
	if err != nil && d.kept != "" {
		if err = os.MkdirAll(d.kept, 0o700); err == nil {
			f, err = os.CreateTemp(d.kept, pattern)
		}
	}
	if err != nil {
		return "", fmt.Errorf("%s can only be written where it stands, and Machines found no folder to keep what it holds in meanwhile, so it is left as it is: %w", path, err)
	}
	_, err = f.Write(old)
	if err == nil {
		err = d.sync(f)
	}
	if err = errors.Join(err, f.Close()); err == nil {
		err = d.syncFolder(filepath.Dir(f.Name()))
	}
	if err != nil {
		_ = os.Remove(f.Name())
		return "", err
	}
	return f.Name(), nil
}

// invariant: a swap is a replace that never lands over another writer's
// change: a file seen there is read again after the new one is synced,
// just before the rename, and one that no longer holds what was seen is
// left as it is (ErrChanged); a write landing between that read and the
// rename is not caught, so the window is narrowed, not closed. A file seen
// not there lands by a hard link of the new one, which the system refuses
// over any name there, so one made since is never replaced (ErrChanged).
// A swap never overwrites in place: where a replace would fall back to
// it, a swap refuses. A file of more than one name is refused too
// (ErrHardLink): a rename would leave its other names on the old bytes.
func (d durable) swap(path string, seen Seen, data []byte, perm fs.FileMode) error {
	was, err := os.Stat(path)
	switch {
	case err == nil:
		if st, ok := was.Sys().(*syscall.Stat_t); ok && st.Nlink > 1 {
			return fmt.Errorf("%s %w: Machines replaces only a file of one name, so it is left as it is", path, ErrHardLink)
		}
		perm = was.Mode().Perm()
	case !errors.Is(err, fs.ErrNotExist):
		return err
	}
	dir := filepath.Dir(path)
	tmp, err := os.CreateTemp(dir, "."+strings.TrimPrefix(filepath.Base(path), ".")+".*.station")
	if err != nil {
		return err
	}
	err = d.fill(tmp, data, perm, was)
	switch {
	case err != nil:
	case seen.There:
		if err = unchanged(path, seen); err == nil {
			err = os.Rename(tmp.Name(), path)
		}
	default:
		switch err = d.link(tmp.Name(), path); {
		case errors.Is(err, fs.ErrExist):
			err = ErrChanged
		case errors.Is(err, syscall.EPERM) || errors.Is(err, syscall.ENOTSUP) || errors.Is(err, syscall.EXDEV):
			err = fmt.Errorf("%s: this volume refuses hard links: Machines makes a file only where it can: %w", path, err)
		}
	}
	if err != nil {
		_ = os.Remove(tmp.Name())
		if errors.Is(err, errOwner) {
			return fmt.Errorf("%s: %w, and Machines writes it only whole, at once", path, err)
		}
		return err
	}
	if !seen.There {
		// invariant: the new file has landed under its name; the one
		// beside it is the same file, and one left by a failed remove
		// holds nothing but Machines' own bytes.
		_ = os.Remove(tmp.Name())
	}
	return d.syncFolder(dir)
}

// invariant: the file is read no further than one byte past what was
// seen: one longer is changed, and is never read whole.
func unchanged(path string, seen Seen) error {
	f, err := os.Open(path) //nolint:gosec // outside: the file the caller swaps.
	var now []byte
	if err == nil {
		now, err = io.ReadAll(io.LimitReader(f, int64(len(seen.Data))+1))
		err = errors.Join(err, f.Close())
	}
	switch {
	case errors.Is(err, fs.ErrNotExist):
		return ErrChanged
	case err != nil:
		return err
	case !bytes.Equal(now, seen.Data):
		return ErrChanged
	}
	return nil
}

// value: the owner a new file cannot be given, so the target is
// written where it stands (through), which keeps its own.
var errOwner = errors.New("the file's owner cannot be kept")

func (d durable) fill(f *os.File, data []byte, perm fs.FileMode, was fs.FileInfo) error {
	_, err := f.Write(data)
	if err == nil {
		err = f.Chmod(perm)
	}
	if err == nil {
		err = keepOwner(f, was)
	}
	if err == nil {
		err = d.sync(f)
	}
	return errors.Join(err, f.Close())
}

func keepOwner(f *os.File, was fs.FileInfo) error {
	if was == nil {
		return nil
	}
	want, ok := was.Sys().(*syscall.Stat_t)
	now, err := f.Stat()
	if !ok || err != nil {
		return err
	}
	have, ok := now.Sys().(*syscall.Stat_t)
	if !ok || (have.Uid == want.Uid && have.Gid == want.Gid) {
		return nil
	}
	err = f.Chown(int(want.Uid), int(want.Gid))
	if errors.Is(err, fs.ErrPermission) {
		return errOwner
	}
	return err
}

// hazard: an overwrite is not atomic: a crash in it leaves the file cut
// short. It is called by through alone, which holds the old bytes saved
// before it, and under the caller's lock (Rewrite) like any replace.
func (d durable) overwrite(path string, data []byte) error {
	f, err := os.OpenFile(path, os.O_WRONLY|os.O_TRUNC, 0) //nolint:gosec // outside: the file the caller names, there already.
	if err != nil {
		return err
	}
	_, err = f.Write(data)
	if err == nil {
		err = d.sync(f)
	}
	return errors.Join(err, f.Close())
}

func (d durable) syncFolder(dir string) error {
	f, err := os.Open(dir) //nolint:gosec // outside: the folder of the file just replaced.
	if err != nil {
		return err
	}
	return errors.Join(d.sync(f), f.Close())
}

func linkTarget(files Rewritable, at string) (string, error) {
	for range linkHops {
		to, link := readlink(files, at)
		if !link {
			return at, nil
		}
		if !filepath.IsAbs(to) {
			to = filepath.Join(filepath.Dir(at), to)
		}
		at = to
	}
	return "", &fs.PathError{Op: "rewrite", Path: at, Err: errors.New("too many links")}
}

func readlink(files Rewritable, at string) (string, bool) {
	to, err := files.Readlink(at)
	return to, err == nil
}
