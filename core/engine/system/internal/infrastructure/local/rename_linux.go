package local

import "golang.org/x/sys/unix"

func exclusive(dir int, from, to string) error {
	return unix.Renameat2(dir, from, dir, to, unix.RENAME_NOREPLACE)
}

func swapped(dir int, one, other string) error {
	return unix.Renameat2(dir, one, dir, other, unix.RENAME_EXCHANGE)
}
