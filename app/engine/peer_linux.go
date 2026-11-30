package engine

import "golang.org/x/sys/unix"

// value: the user the peer of a local socket runs as, as the kernel says it.
func peer(fd int) (int, error) {
	cred, err := unix.GetsockoptUcred(fd, unix.SOL_SOCKET, unix.SO_PEERCRED)
	if err != nil {
		return -1, err
	}
	return int(cred.Uid), nil
}
