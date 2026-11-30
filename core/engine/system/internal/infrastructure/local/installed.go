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
	folder, err := identity(filepath.Dir(resolved))
	if err != nil {
		return contract.Installed{}, false, contract.Failed.Because(path, err)
	}
	owner := contract.Other
	switch stat.Uid {
	case 0:
		owner = contract.Root
	case uint32(os.Getuid()):
		owner = contract.Self
	}
	return contract.Installed{
		Path: resolved, Owner: owner, Permissions: contract.Permissions(stat.Mode & 0o777), Head: first[:n],
		File: contract.Identity{Device: uint64(stat.Dev), Inode: stat.Ino}, Folder: folder,
	}, true, nil
}

// value: the device and inode of the folder at path, read from the folder opened, no link followed at its last name.
func identity(path string) (contract.Identity, error) {
	fd, err := unix.Open(path, unix.O_RDONLY|unix.O_DIRECTORY|unix.O_NOFOLLOW|unix.O_CLOEXEC, 0)
	if err != nil {
		return contract.Identity{}, err
	}
	defer unix.Close(fd)
	var stat unix.Stat_t
	if err := unix.Fstat(fd, &stat); err != nil {
		return contract.Identity{}, err
	}
	return contract.Identity{Device: uint64(stat.Dev), Inode: stat.Ino}, nil
}
