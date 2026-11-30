package local

import (
	"syscall"

	"golang.org/x/sys/unix"
)

// value: the user the peer of a local socket runs as, as the kernel says it.
func Peer(raw syscall.RawConn) (int, error) {
	uid, read := -1, error(nil)
	if err := raw.Control(func(fd uintptr) {
		cred, err := unix.GetsockoptXucred(int(fd), unix.SOL_LOCAL, unix.LOCAL_PEERCRED)
		if err != nil {
			read = err
			return
		}
		uid = int(cred.Uid)
	}); err != nil {
		return -1, err
	}
	return uid, read
}
