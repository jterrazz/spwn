package local

import (
	"bytes"
	"context"
	"crypto/sha256"
	"errors"
	"io"
	"os"
	"path"
	"slices"
	"strings"

	"golang.org/x/sys/unix"

	"spwn.sh/core/engine/system/contract"
)

const openFolder = unix.O_RDONLY | unix.O_DIRECTORY | unix.O_NOFOLLOW | unix.O_NONBLOCK | unix.O_CLOEXEC

// value: one name under a folder an erase or a move walked: its path from that folder, whether it is a folder, and
// its nine bits of permission.
type walked struct {
	name   string
	folder bool
	mode   uint32
}

// value: a folder below the root, opened with no link followed on its way or at its end: the folder that holds it, its
// own name there, and the folder itself.
func (f Files) top(name string) (int, string, int, error) {
	dir, base, err := f.folder(name)
	if err != nil {
		return -1, "", -1, err
	}
	fd, err := unix.Openat(dir, base, openFolder, 0)
	if err != nil {
		refused := refusal(dir, base, name, err, contract.NoFolder)
		_ = unix.Close(dir)
		return -1, "", -1, refused
	}
	return dir, base, fd, nil
}

// invariant: every name under a folder, each folder before what it holds, is read with no link followed; a folder on
// another disk is refused, and so is, when strict, a link, a file of a second name, or anything no plain file or folder.
func survey(fd int, under string, device uint64, strict bool, name string) ([]walked, error) {
	dupe, err := unix.Dup(fd)
	if err != nil {
		return nil, contract.Failed.Because(name, err)
	}
	folder := os.NewFile(uintptr(dupe), under)
	names, err := folder.Readdirnames(-1)
	_ = folder.Close()
	if err != nil {
		return nil, contract.Failed.Because(name, err)
	}
	slices.Sort(names)
	var found []walked
	for _, child := range names {
		at := path.Join(under, child)
		said := path.Join(name, at)
		var stat unix.Stat_t
		if err := unix.Fstatat(fd, child, &stat, unix.AT_SYMLINK_NOFOLLOW); err != nil {
			return nil, contract.Failed.Because(said, err)
		}
		mode := uint32(stat.Mode) & 0o777
		switch uint32(stat.Mode) & unix.S_IFMT {
		case unix.S_IFDIR:
			if uint64(stat.Dev) != device {
				return nil, contract.OtherDisk.Of(said)
			}
			next, err := unix.Openat(fd, child, openFolder, 0)
			if err != nil {
				return nil, refusal(fd, child, said, err, contract.NoFolder)
			}
			found = append(found, walked{name: at, folder: true, mode: mode})
			deeper, err := survey(next, at, device, strict, name)
			_ = unix.Close(next)
			if err != nil {
				return nil, err
			}
			found = append(found, deeper...)
		case unix.S_IFREG:
			if strict && stat.Nlink > 1 {
				return nil, contract.TwoNames.Of(said)
			}
			found = append(found, walked{name: at, mode: mode})
		case unix.S_IFLNK:
			if strict {
				return nil, contract.Link.Of(said)
			}
			found = append(found, walked{name: at})
		default:
			if strict {
				return nil, contract.NotAFile.Of(said)
			}
			found = append(found, walked{name: at})
		}
	}
	return found, nil
}

func (f Files) Erase(_ context.Context, name string) error {
	dir, base, fd, err := f.top(name)
	if err != nil {
		return err
	}
	defer unix.Close(dir)
	var stat unix.Stat_t
	err = unix.Fstat(fd, &stat)
	if err == nil {
		_, err = survey(fd, ".", uint64(stat.Dev), false, name)
	} else {
		err = contract.Failed.Because(name, err)
	}
	_ = unix.Close(fd)
	if err != nil {
		return err
	}
	if err := removeAt(dir, base); err != nil {
		return contract.Failed.Because(name, err)
	}
	_ = unix.Fsync(dir)
	return nil
}

func (f Files) Move(ctx context.Context, from, to string) error {
	sourceDir, sourceBase, source, err := f.top(from)
	if err != nil {
		return err
	}
	defer unix.Close(sourceDir)
	defer unix.Close(source)
	var stat unix.Stat_t
	if err := unix.Fstat(source, &stat); err != nil {
		return contract.Failed.Because(from, err)
	}
	entries, err := survey(source, ".", uint64(stat.Dev), true, from)
	if err != nil {
		return err
	}
	dir, base, err := f.folder(to)
	if err != nil {
		return err
	}
	defer unix.Close(dir)
	var there unix.Stat_t
	if err := unix.Fstatat(dir, base, &there, unix.AT_SYMLINK_NOFOLLOW); !errors.Is(err, unix.ENOENT) {
		return contract.Taken.Of(to)
	}
	temporary := "." + base + ".spwn-" + token()
	if err := unix.Mkdirat(dir, temporary, 0o700); err != nil {
		return contract.Failed.Because(to, err)
	}
	abandon := func(err error) error {
		_ = removeAt(dir, temporary)
		return err
	}
	landing, err := unix.Openat(dir, temporary, openFolder, 0)
	if err != nil {
		return abandon(contract.Failed.Because(to, err))
	}
	sums := map[string][]byte{}
	for _, e := range entries {
		if ctx.Err() != nil {
			_ = unix.Close(landing)
			return abandon(contract.Interrupted.Because(from, ctx.Err()))
		}
		sum, err := copied(source, landing, e, from)
		if err != nil {
			_ = unix.Close(landing)
			return abandon(err)
		}
		if !e.folder {
			sums[e.name] = sum
		}
	}
	err = unix.Fchmod(landing, uint32(stat.Mode)&0o777)
	if closed := unix.Close(landing); err == nil {
		err = closed
	}
	switch {
	case err != nil:
		return abandon(contract.Failed.Because(to, err))
	case ctx.Err() != nil:
		return abandon(contract.Interrupted.Because(from, ctx.Err()))
	}
	if err := exclusive(dir, temporary, base); err != nil {
		if errors.Is(err, unix.EEXIST) || errors.Is(err, unix.ENOTEMPTY) {
			return abandon(contract.Taken.Of(to))
		}
		return abandon(contract.Failed.Because(to, err))
	}
	_ = unix.Fsync(dir)
	kept := released(source, entries, sums)
	if len(kept) > 0 {
		return contract.Changed.Of(from + ": " + strings.Join(kept, ", ") + " changed during the move, and stayed")
	}
	if err := unix.Unlinkat(sourceDir, sourceBase, unix.AT_REMOVEDIR); err != nil {
		return contract.Failed.Because(from, err)
	}
	_ = unix.Fsync(sourceDir)
	return nil
}

// invariant: a name under a folder held open is reached one folder at a time, none of them a link, so what was swapped
// on the way since the folder was walked is never reached.
func under(fd int, name string, flags int) (int, error) {
	parts := strings.Split(name, "/")
	at, err := unix.Dup(fd)
	if err != nil {
		return -1, err
	}
	for i, part := range parts {
		how := openFolder
		if i == len(parts)-1 {
			how = flags
		}
		next, err := unix.Openat(at, part, how, 0)
		_ = unix.Close(at)
		if err != nil {
			return -1, err
		}
		at = next
	}
	return at, nil
}

// invariant: a file is copied from what it held when it was opened, its bytes summed as they are read, and the copy is
// read back from the disk and held to that sum; a folder is made with the bits it had.
func copied(source, landing int, e walked, from string) ([]byte, error) {
	said := path.Join(from, e.name)
	parent, base := path.Dir(e.name), path.Base(e.name)
	into := landing
	if parent != "." {
		opened, err := under(landing, parent, openFolder)
		if err != nil {
			return nil, contract.Failed.Because(said, err)
		}
		defer unix.Close(opened)
		into = opened
	}
	if e.folder {
		err := unix.Mkdirat(into, base, 0o700)
		if err == nil {
			err = unix.Fchmodat(into, base, e.mode, 0)
		}
		if err != nil {
			return nil, contract.Failed.Because(said, err)
		}
		return nil, nil
	}
	in, err := under(source, e.name, unix.O_RDONLY|unix.O_NOFOLLOW|unix.O_NONBLOCK|unix.O_CLOEXEC)
	if err != nil {
		return nil, contract.Changed.Because(said, err)
	}
	reading := os.NewFile(uintptr(in), said)
	defer reading.Close()
	var stat unix.Stat_t
	if err := unix.Fstat(in, &stat); err != nil || uint32(stat.Mode)&unix.S_IFMT != unix.S_IFREG || stat.Nlink > 1 {
		return nil, contract.Changed.Of(said)
	}
	out, err := unix.Openat(into, base, unix.O_WRONLY|unix.O_CREAT|unix.O_EXCL|unix.O_NOFOLLOW|unix.O_CLOEXEC, 0o600)
	if err != nil {
		return nil, contract.Failed.Because(said, err)
	}
	writing := os.NewFile(uintptr(out), said)
	summed := sha256.New()
	_, err = io.Copy(io.MultiWriter(writing, summed), reading)
	if err == nil {
		err = writing.Chmod(os.FileMode(e.mode))
	}
	if err == nil {
		err = writing.Sync()
	}
	if closed := writing.Close(); err == nil {
		err = closed
	}
	if err != nil {
		return nil, contract.Failed.Because(said, err)
	}
	sum := summed.Sum(nil)
	again, err := summedAt(into, base)
	if err != nil || !bytes.Equal(again, sum) {
		return nil, contract.Failed.Because(said, errors.New("the copy does not read back as its source"))
	}
	return sum, nil
}

func summedAt(dir int, name string) ([]byte, error) {
	fd, err := under(dir, name, unix.O_RDONLY|unix.O_NOFOLLOW|unix.O_NONBLOCK|unix.O_CLOEXEC)
	if err != nil {
		return nil, err
	}
	file := os.NewFile(uintptr(fd), name)
	defer file.Close()
	summed := sha256.New()
	if _, err := io.Copy(summed, file); err != nil {
		return nil, err
	}
	return summed.Sum(nil), nil
}

// invariant: the source goes once its copy landed, whatever the context says since, deepest first: a file only while
// its bytes still sum to what landed, a folder only once empty. What stays is answered by name.
func released(source int, entries []walked, sums map[string][]byte) []string {
	var kept []string
	for _, e := range slices.Backward(entries) {
		parent, base := path.Dir(e.name), path.Base(e.name)
		dir := source
		if parent != "." {
			opened, err := under(source, parent, openFolder)
			if err != nil {
				kept = append(kept, e.name)
				continue
			}
			dir = opened
		}
		if e.folder {
			if err := unix.Unlinkat(dir, base, unix.AT_REMOVEDIR); err != nil && !errors.Is(err, unix.ENOTEMPTY) && !errors.Is(err, unix.EEXIST) {
				kept = append(kept, e.name)
			}
		} else if now, err := summedAt(dir, base); err != nil || !bytes.Equal(now, sums[e.name]) || unix.Unlinkat(dir, base, 0) != nil {
			kept = append(kept, e.name)
		}
		if dir != source {
			_ = unix.Close(dir)
		}
	}
	slices.Reverse(kept)
	return kept
}
