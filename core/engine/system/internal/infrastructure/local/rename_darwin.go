package local

import "golang.org/x/sys/unix"

func exclusive(dir int, from, to string) error {
	return unix.RenameatxNp(dir, from, dir, to, unix.RENAME_EXCL)
}

func swapped(dir int, one, other string) error {
	return unix.RenameatxNp(dir, one, dir, other, unix.RENAME_SWAP)
}
