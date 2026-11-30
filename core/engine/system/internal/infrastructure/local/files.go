package local

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"io"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"time"

	"golang.org/x/sys/unix"

	"spwn.sh/core/engine/system/contract"
	"spwn.sh/core/engine/system/internal/domain"
	"spwn.sh/core/kernel/failure"
)

// value: the most bytes of a file a write reads again to hold it against what was seen.
const mostHeld = 64 << 20

// value: the files below one folder of this computer, the root, which is resolved once when it is opened, a root that
// is a link holding the folder it names, and held open from then on: every name is reached from that descriptor, never
// from a path.
type Files struct {
	root *os.File
}

func Open(root string) (Files, error) {
	resolved, err := filepath.EvalSymlinks(root)
	if err != nil {
		return Files{}, contract.NoFolder.Because(root, err)
	}
	fd, err := unix.Open(resolved, unix.O_RDONLY|unix.O_DIRECTORY|unix.O_NOFOLLOW|unix.O_NONBLOCK|unix.O_CLOEXEC, 0)
	if err != nil {
		return Files{}, contract.NoFolder.Because(root, err)
	}
	return Files{root: os.NewFile(uintptr(fd), resolved)}, nil
}

// invariant: the root is the folder that was opened, held by its descriptor: a root moved, replaced or swapped for a
// link since, by itself or by a folder above it, is still that folder, and its path is never read again. What this
// answers is the root opened again from itself, a descriptor of its own with its own lock and its own place in a
// listing, which the caller closes.
func (f Files) opened(name string) (int, error) {
	fd, err := unix.Openat(int(f.root.Fd()), ".", unix.O_RDONLY|unix.O_DIRECTORY|unix.O_NOFOLLOW|unix.O_NONBLOCK|unix.O_CLOEXEC, 0)
	runtime.KeepAlive(f.root)
	if err != nil {
		return -1, contract.Moved.Because(name, err)
	}
	return fd, nil
}

// invariant: the folder of a name is opened one name at a time from the root, each with no link followed and
// without waiting on anything that is no folder; the descriptor it answers is the folder itself, so nothing swapped on
// the way after it is opened is ever reached.
func (f Files) folder(name string) (int, string, error) {
	parts, err := domain.Clean(name)
	if err != nil {
		return -1, "", err
	}
	fd, err := f.opened(name)
	if err != nil {
		return -1, "", err
	}
	for _, part := range parts[:len(parts)-1] {
		next, err := unix.Openat(fd, part, unix.O_RDONLY|unix.O_DIRECTORY|unix.O_NOFOLLOW|unix.O_NONBLOCK|unix.O_CLOEXEC, 0)
		if err != nil {
			refused := refusal(fd, part, name, err, contract.NoFolder)
			_ = unix.Close(fd)
			return -1, "", refused
		}
		_ = unix.Close(fd)
		fd = next
	}
	return fd, parts[len(parts)-1], nil
}

// value: why a name could not be opened, in the words of the door: a link is a link, whatever the system says.
func refusal(dir int, part, name string, err error, absent failure.Mode) error {
	var stat unix.Stat_t
	if unix.Fstatat(dir, part, &stat, unix.AT_SYMLINK_NOFOLLOW) == nil && stat.Mode&unix.S_IFMT == unix.S_IFLNK {
		return contract.Link.Of(name)
	}
	switch {
	case errors.Is(err, unix.ELOOP):
		return contract.Link.Of(name)
	case errors.Is(err, unix.ENOENT), errors.Is(err, unix.ENOTDIR):
		return absent.Of(name)
	}
	return contract.Failed.Because(name, err)
}

// value: a file opened under its folder for reading, never through a link and never waiting on a pipe; absent is
// a file not there.
func (f Files) open(dir int, base, name string) (*os.File, unix.Stat_t, bool, error) {
	var stat unix.Stat_t
	fd, err := unix.Openat(dir, base, unix.O_RDONLY|unix.O_NOFOLLOW|unix.O_NONBLOCK|unix.O_CLOEXEC, 0)
	if errors.Is(err, unix.ENOENT) {
		return nil, stat, false, nil
	}
	if err != nil {
		return nil, stat, false, refusal(dir, base, name, err, contract.NoFile)
	}
	if err := unix.Fstat(fd, &stat); err != nil {
		_ = unix.Close(fd)
		return nil, stat, false, contract.Failed.Because(name, err)
	}
	if stat.Mode&unix.S_IFMT != unix.S_IFREG {
		_ = unix.Close(fd)
		return nil, stat, false, contract.NotAFile.Of(name)
	}
	return os.NewFile(uintptr(fd), name), stat, true, nil
}

func (f Files) Read(_ context.Context, name string, most int) (contract.Read, error) {
	dir, base, err := f.folder(name)
	if err != nil {
		return contract.Read{}, err
	}
	defer unix.Close(dir)
	file, stat, there, err := f.open(dir, base, name)
	switch {
	case err != nil:
		return contract.Read{}, err
	case !there:
		return contract.Read{}, contract.NoFile.Of(name)
	}
	defer file.Close()
	if stat.Nlink > 1 {
		return contract.Read{}, contract.TwoNames.Of(name)
	}
	if stat.Size > int64(most) {
		return contract.Read{}, contract.TooLarge.Of(name)
	}
	data, err := io.ReadAll(io.LimitReader(file, int64(most)+1))
	switch {
	case err != nil:
		return contract.Read{}, contract.Failed.Because(name, err)
	case len(data) > most:
		return contract.Read{}, contract.TooLarge.Of(name)
	}
	return contract.Read{Bytes: data, Seen: domain.Saw(data)}, nil
}

// invariant: a write or a removal holds its folder, by a lock on the folder itself that leaves no file, from the
// read that holds what is there against what was seen to the rename; the folder must be the owner's and closed to
// others, and what is there a plain file of one name, the owner's. A folder another holds is waited on until it is
// let go or the context is done, never past it.
func (f Files) held(ctx context.Context, name string, act func(dir int, base string, stat unix.Stat_t, there bool) error, seen contract.Seen) error {
	dir, base, err := f.folder(name)
	if err != nil {
		return err
	}
	defer unix.Close(dir)
	var folder unix.Stat_t
	if err := unix.Fstat(dir, &folder); err != nil {
		return contract.Failed.Because(name, err)
	}
	switch {
	case int(folder.Uid) != os.Geteuid():
		return contract.NotOwner.Of(name)
	case folder.Mode&0o002 != 0:
		return contract.OpenFolder.Of(name)
	}
	if err := hold(ctx, dir, name); err != nil {
		return err
	}
	defer unix.Flock(dir, unix.LOCK_UN)
	file, stat, there, err := f.open(dir, base, name)
	if err != nil {
		return err
	}
	var data []byte
	if there {
		data, err = io.ReadAll(io.LimitReader(file, mostHeld+1))
		_ = file.Close()
		switch {
		case err != nil:
			return contract.Failed.Because(name, err)
		case stat.Nlink > 1:
			return contract.TwoNames.Of(name)
		case int(stat.Uid) != os.Geteuid():
			return contract.NotOwner.Of(name)
		}
	}
	if !domain.Same(seen, there, data) {
		return contract.Changed.Of(name)
	}
	return act(dir, base, stat, there)
}

// value: how often a folder another holds is tried again.
const retried = 10 * time.Millisecond

func hold(ctx context.Context, dir int, name string) error {
	for {
		err := unix.Flock(dir, unix.LOCK_EX|unix.LOCK_NB)
		switch {
		case err == nil:
			return nil
		case !errors.Is(err, unix.EWOULDBLOCK):
			return contract.Failed.Because(name, err)
		}
		select {
		case <-ctx.Done():
			return contract.Interrupted.Because(name, ctx.Err())
		case <-time.After(retried):
		}
	}
}

func (f Files) Write(ctx context.Context, name string, data []byte, mode contract.Permissions, seen contract.Seen) error {
	return f.held(ctx, name, func(dir int, base string, stat unix.Stat_t, there bool) error {
		kept := domain.Kept(contract.Permissions(stat.Mode), there, mode)
		temporary, err := f.land(dir, base, name, data, kept)
		if err != nil {
			return err
		}
		if err := f.still(dir, base, name, stat, there); err != nil {
			_ = unix.Unlinkat(dir, temporary, 0)
			return err
		}
		if err := landed(dir, temporary, base, there); err != nil {
			_ = unix.Unlinkat(dir, temporary, 0)
			if errors.Is(err, unix.EEXIST) {
				return contract.Changed.Of(name)
			}
			return contract.Failed.Because(name, err)
		}
		_ = unix.Fsync(dir)
		return nil
	}, seen)
}

// invariant: a file seen absent lands only where still no name is, by a rename that never replaces.
func landed(dir int, temporary, base string, there bool) error {
	if !there {
		return exclusive(dir, temporary, base)
	}
	return unix.Renameat(dir, temporary, dir, base)
}

func (f Files) Remove(ctx context.Context, name string, seen contract.Seen) error {
	return f.held(ctx, name, func(dir int, base string, stat unix.Stat_t, there bool) error {
		if !there {
			return contract.NoFile.Of(name)
		}
		if err := f.still(dir, base, name, stat, there); err != nil {
			return err
		}
		if err := unix.Unlinkat(dir, base, 0); err != nil {
			return contract.Failed.Because(name, err)
		}
		return nil
	}, seen)
}

// invariant: a folder is listed from the descriptor it was opened at, one name at a time from the root with no link
// followed, so what is listed is the folder that was reached.
func (f Files) List(_ context.Context, folder string) ([]string, error) {
	fd, err := f.opened(folder)
	if folder != "." && err == nil {
		_ = unix.Close(fd)
		fd, err = f.under(folder, contract.NoFolder)
	}
	if err != nil {
		return nil, err
	}
	opened := os.NewFile(uintptr(fd), folder)
	defer opened.Close()
	names, err := opened.Readdirnames(-1)
	if err != nil {
		return nil, contract.Failed.Because(folder, err)
	}
	slices.Sort(names)
	return names, nil
}

// invariant: each folder on the way is made, or opened when it is there, from the folder before it, with no link
// followed; a name there that is no folder is refused, and a folder made is the owner's and closed to others.
func (f Files) Make(_ context.Context, folder string) error {
	parts, err := domain.Clean(folder)
	if err != nil {
		return err
	}
	fd, err := f.opened(folder)
	if err != nil {
		return err
	}
	for _, part := range parts {
		next, err := -1, unix.Mkdirat(fd, part, 0o755)
		if err == nil || errors.Is(err, unix.EEXIST) {
			next, err = unix.Openat(fd, part, unix.O_RDONLY|unix.O_DIRECTORY|unix.O_NOFOLLOW|unix.O_NONBLOCK|unix.O_CLOEXEC, 0)
		}
		if err != nil {
			refused := refusal(fd, part, folder, err, contract.NotAFile)
			_ = unix.Close(fd)
			return refused
		}
		_ = unix.Close(fd)
		fd = next
	}
	return unix.Close(fd)
}

// value: the folder of a name itself, opened below its own folder with no link followed; absent is how a name not
// there, or no folder, is said.
func (f Files) under(name string, absent failure.Mode) (int, error) {
	dir, base, err := f.folder(name)
	if err != nil {
		return -1, err
	}
	defer unix.Close(dir)
	fd, err := unix.Openat(dir, base, unix.O_RDONLY|unix.O_DIRECTORY|unix.O_NOFOLLOW|unix.O_NONBLOCK|unix.O_CLOEXEC, 0)
	if err != nil {
		return -1, refusal(dir, base, name, err, absent)
	}
	return fd, nil
}

// invariant: what is at the name when the write lands is the file that was held: the same file, or still nothing.
func (f Files) still(dir int, base, name string, held unix.Stat_t, there bool) error {
	var now unix.Stat_t
	err := unix.Fstatat(dir, base, &now, unix.AT_SYMLINK_NOFOLLOW)
	switch {
	case !there && errors.Is(err, unix.ENOENT):
		return nil
	case !there, err != nil, now.Dev != held.Dev, now.Ino != held.Ino:
		return contract.Changed.Of(name)
	}
	return nil
}

// value: the bytes written whole to a new file of its own beside the name, at its mode, flushed; the name of that
// file, which nothing else can hold.
func (f Files) land(dir int, base, name string, data []byte, mode contract.Permissions) (string, error) {
	temporary := "." + base + ".spwn-" + token()
	fd, err := unix.Openat(dir, temporary, unix.O_WRONLY|unix.O_CREAT|unix.O_EXCL|unix.O_NOFOLLOW|unix.O_CLOEXEC, uint32(mode))
	if err != nil {
		return "", contract.Failed.Because(name, err)
	}
	file := os.NewFile(uintptr(fd), temporary)
	_, err = file.Write(data)
	if err == nil {
		err = file.Chmod(os.FileMode(mode))
	}
	if err == nil {
		err = file.Sync()
	}
	if closed := file.Close(); err == nil {
		err = closed
	}
	if err != nil {
		_ = unix.Unlinkat(dir, temporary, 0)
		return "", contract.Failed.Because(name, err)
	}
	return temporary, nil
}

func token() string {
	random := make([]byte, 8)
	_, _ = rand.Read(random)
	return hex.EncodeToString(random)
}

// invariant: an archive is read whole and judged before anything is made; it lands in a folder of its own beside
// its name, which is taken in one rename that never replaces anything, so it is there whole or not at all, and what
// was made is taken away when it does not land.
func (f Files) Unpack(_ context.Context, archive []byte, into string, bounds contract.Bounds) error {
	entries, err := domain.Entries(archive, into, bounds)
	if err != nil {
		return err
	}
	dir, base, err := f.folder(into)
	if err != nil {
		return err
	}
	defer unix.Close(dir)
	var stat unix.Stat_t
	if err := unix.Fstatat(dir, base, &stat, unix.AT_SYMLINK_NOFOLLOW); !errors.Is(err, unix.ENOENT) {
		return contract.Taken.Of(into)
	}
	temporary := "." + base + ".spwn-" + token()
	if err := unix.Mkdirat(dir, temporary, 0o700); err != nil {
		return contract.Failed.Because(into, err)
	}
	abandon := func(err error) error {
		_ = removeAt(dir, temporary)
		return err
	}
	for _, entry := range entries {
		if err := f.place(dir, temporary, entry); err != nil {
			return abandon(contract.Hostile.Because(into, err))
		}
	}
	if err := unix.Fchmodat(dir, temporary, 0o755, 0); err != nil {
		return abandon(contract.Failed.Because(into, err))
	}
	if err := exclusive(dir, temporary, base); err != nil {
		if errors.Is(err, unix.EEXIST) || errors.Is(err, unix.ENOTEMPTY) {
			return abandon(contract.Taken.Of(into))
		}
		return abandon(contract.Failed.Because(into, err))
	}
	return nil
}

// invariant: the two names are judged by their letters, then reached from one folder opened with no link followed;
// each must be there, a file or a folder of the owner's and no link, in a folder of the owner's closed to others, and
// the system trades them in one rename.
func (f Files) Exchange(_ context.Context, one, other string) error {
	dir, base, err := f.folder(one)
	if err != nil {
		return err
	}
	defer unix.Close(dir)
	parts, err := domain.Clean(other)
	if err != nil {
		return err
	}
	ones, _ := domain.Clean(one)
	if len(parts) != len(ones) || !slices.Equal(parts[:len(parts)-1], ones[:len(ones)-1]) {
		return contract.Apart.Of(one + " and " + other)
	}
	var folder unix.Stat_t
	if err := unix.Fstat(dir, &folder); err != nil {
		return contract.Failed.Because(one, err)
	}
	switch {
	case int(folder.Uid) != os.Geteuid():
		return contract.NotOwner.Of(one)
	case folder.Mode&0o002 != 0:
		return contract.OpenFolder.Of(one)
	}
	for _, name := range []struct{ base, said string }{{base, one}, {parts[len(parts)-1], other}} {
		var stat unix.Stat_t
		err := unix.Fstatat(dir, name.base, &stat, unix.AT_SYMLINK_NOFOLLOW)
		switch {
		case errors.Is(err, unix.ENOENT):
			return contract.NoFile.Of(name.said)
		case err != nil:
			return contract.Failed.Because(name.said, err)
		case stat.Mode&unix.S_IFMT == unix.S_IFLNK:
			return contract.Link.Of(name.said)
		case stat.Mode&unix.S_IFMT != unix.S_IFREG && stat.Mode&unix.S_IFMT != unix.S_IFDIR:
			return contract.NotAFile.Of(name.said)
		case int(stat.Uid) != os.Geteuid():
			return contract.NotOwner.Of(name.said)
		}
	}
	if err := swapped(dir, base, parts[len(parts)-1]); err != nil {
		return contract.Failed.Because(one, err)
	}
	_ = unix.Fsync(dir)
	return nil
}

func (f Files) Discard(_ context.Context, folder string) error {
	dir, base, err := f.folder(folder)
	if err != nil {
		return err
	}
	defer unix.Close(dir)
	var stat unix.Stat_t
	err = unix.Fstatat(dir, base, &stat, unix.AT_SYMLINK_NOFOLLOW)
	switch {
	case errors.Is(err, unix.ENOENT):
		return contract.NoFolder.Of(folder)
	case err != nil:
		return contract.Failed.Because(folder, err)
	case stat.Mode&unix.S_IFMT == unix.S_IFLNK:
		return contract.Link.Of(folder)
	case stat.Mode&unix.S_IFMT != unix.S_IFDIR:
		return contract.NoFolder.Of(folder)
	case int(stat.Uid) != os.Geteuid():
		return contract.NotOwner.Of(folder)
	}
	if err := removeAt(dir, base); err != nil {
		return contract.Failed.Because(folder, err)
	}
	return nil
}

func (f Files) Unlink(_ context.Context, name, target string) error {
	dir, base, err := f.folder(name)
	if err != nil {
		return err
	}
	defer unix.Close(dir)
	var stat unix.Stat_t
	err = unix.Fstatat(dir, base, &stat, unix.AT_SYMLINK_NOFOLLOW)
	switch {
	case errors.Is(err, unix.ENOENT):
		return contract.NoFile.Of(name)
	case err != nil:
		return contract.Failed.Because(name, err)
	case stat.Mode&unix.S_IFMT != unix.S_IFLNK:
		return contract.Elsewhere.Of(name)
	case int(stat.Uid) != os.Geteuid():
		return contract.NotOwner.Of(name)
	}
	held := make([]byte, len(target)+1)
	n, err := unix.Readlinkat(dir, base, held)
	switch {
	case err != nil:
		return contract.Failed.Because(name, err)
	case string(held[:n]) != target:
		return contract.Elsewhere.Of(name)
	}
	if err := unix.Unlinkat(dir, base, 0); err != nil {
		return contract.Failed.Because(name, err)
	}
	_ = unix.Fsync(dir)
	return nil
}

// invariant: a folder the engine made is taken away from the folder held open, name by name, and no link is followed:
// a name that is not a folder is unlinked, never walked into.
func removeAt(dir int, name string) error {
	fd, err := unix.Openat(dir, name, unix.O_RDONLY|unix.O_DIRECTORY|unix.O_NOFOLLOW|unix.O_CLOEXEC, 0)
	if err != nil {
		return unix.Unlinkat(dir, name, 0)
	}
	folder := os.NewFile(uintptr(fd), name)
	entries, err := folder.ReadDir(-1)
	for _, entry := range entries {
		if err != nil {
			break
		}
		if entry.IsDir() {
			err = removeAt(fd, entry.Name())
		} else {
			err = unix.Unlinkat(fd, entry.Name(), 0)
		}
	}
	if closed := folder.Close(); err == nil {
		err = closed
	}
	if err != nil {
		return err
	}
	return unix.Unlinkat(dir, name, unix.AT_REMOVEDIR)
}

// invariant: an entry is made under the folder of the archive alone, each folder of its name made or opened with no
// link followed, its file created where nothing is.
func (f Files) place(dir int, top string, entry domain.Entry) error {
	parts, err := domain.Clean(top + "/" + entry.Name)
	if err != nil {
		return err
	}
	fd, err := unix.Openat(dir, parts[0], unix.O_RDONLY|unix.O_DIRECTORY|unix.O_NOFOLLOW|unix.O_CLOEXEC, 0)
	if err != nil {
		return err
	}
	last := len(parts) - 1
	if entry.Folder {
		last = len(parts)
	}
	for _, part := range parts[1:last] {
		if err := unix.Mkdirat(fd, part, 0o755); err != nil && !errors.Is(err, unix.EEXIST) {
			_ = unix.Close(fd)
			return err
		}
		next, err := unix.Openat(fd, part, unix.O_RDONLY|unix.O_DIRECTORY|unix.O_NOFOLLOW|unix.O_CLOEXEC, 0)
		_ = unix.Close(fd)
		if err != nil {
			return err
		}
		fd = next
	}
	defer unix.Close(fd)
	if entry.Folder {
		return nil
	}
	mode := uint32(0o644)
	if entry.Runs {
		mode = 0o755
	}
	file, err := unix.Openat(fd, parts[len(parts)-1], unix.O_WRONLY|unix.O_CREAT|unix.O_EXCL|unix.O_NOFOLLOW|unix.O_CLOEXEC, mode)
	if err != nil {
		return err
	}
	written := os.NewFile(uintptr(file), entry.Name)
	_, err = written.Write(entry.Bytes)
	if closed := written.Close(); err == nil {
		err = closed
	}
	return err
}
