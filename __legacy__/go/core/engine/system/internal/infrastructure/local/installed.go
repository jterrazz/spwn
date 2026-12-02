package local

import (
	"context"
	"errors"
	"io"
	"os"
	"path/filepath"

	"golang.org/x/sys/unix"

	"spwn.sh/core/engine/system/contract"
)

// value: the most bytes of a program the door reads to say what kind of file it is.
const head = 4

// value: the programs installed on this computer, read and never run.
type Installs struct{}

// invariant: what is said of the program is read from the one file opened, after its links were followed, so its
// owner, its mode and its first bytes are those of the same file; nothing at the path, or a link that leads nowhere,
// is not there.
func (Installs) Installed(_ context.Context, path string) (contract.Installed, bool, error) {
	if !filepath.IsAbs(path) || filepath.Clean(path) != path {
		return contract.Installed{}, false, contract.Outside.Of(path)
	}
	resolved, err := filepath.EvalSymlinks(path)
	if errors.Is(err, os.ErrNotExist) {
		return contract.Installed{}, false, nil
	}
	if err != nil {
		return contract.Installed{}, false, contract.Failed.Because(path, err)
	}
	fd, err := unix.Open(resolved, unix.O_RDONLY|unix.O_NOFOLLOW|unix.O_NONBLOCK|unix.O_CLOEXEC, 0)
	if errors.Is(err, unix.ENOENT) {
		return contract.Installed{}, false, nil
	}
	if err != nil {
		return contract.Installed{}, false, contract.Failed.Because(path, err)
	}
	file := os.NewFile(uintptr(fd), resolved)
	defer file.Close()
	var stat unix.Stat_t
	if err := unix.Fstat(fd, &stat); err != nil {
		return contract.Installed{}, false, contract.Failed.Because(path, err)
	}
	if stat.Mode&unix.S_IFMT != unix.S_IFREG {
		return contract.Installed{}, false, contract.NotAFile.Of(path)
	}
	first := make([]byte, head)
	n, err := io.ReadFull(file, first)
	if err != nil && !errors.Is(err, io.ErrUnexpectedEOF) && !errors.Is(err, io.EOF) {
		return contract.Installed{}, false, contract.Failed.Because(path, err)
	}
	folder, err := opened(filepath.Dir(resolved))
	if err != nil {
		return contract.Installed{}, false, contract.Failed.Because(path, err)
	}
	return contract.Installed{
		Path: resolved, Owner: owned(stat.Uid), Permissions: contract.Permissions(stat.Mode & 0o777), Head: first[:n],
		File: contract.Identity{Device: uint64(stat.Dev), Inode: stat.Ino}, Folder: contract.Identity{Device: uint64(folder.Dev), Inode: folder.Ino},
		FolderOwner: owned(folder.Uid), FolderPermissions: contract.Permissions(folder.Mode & 0o777),
	}, true, nil
}

// value: who owns a file or a folder, by its user id.
func owned(uid uint32) contract.Owner {
	switch uid {
	case 0:
		return contract.Root
	case uint32(os.Getuid()):
		return contract.Self
	}
	return contract.Other
}

// value: what the folder at path is, read from the folder opened, no link followed at its last name.
func opened(path string) (unix.Stat_t, error) {
	var stat unix.Stat_t
	fd, err := unix.Open(path, unix.O_RDONLY|unix.O_DIRECTORY|unix.O_NOFOLLOW|unix.O_CLOEXEC, 0)
	if err != nil {
		return stat, err
	}
	defer unix.Close(fd)
	err = unix.Fstat(fd, &stat)
	return stat, err
}
