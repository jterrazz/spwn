package local

import (
	"errors"

	"golang.org/x/sys/unix"
)

// invariant: something answers on a local socket when a connection to its path is taken, or waits on a listener
// whose queue is full; nothing at the path, a file that is no socket, and a socket nobody listens on answer nothing.
// The connection is never written to and is closed at once, and the ask never waits: a socket is asked, not read.
func Answers(path string) bool {
	if path == "" || len(path) >= len(unix.RawSockaddrUnix{}.Path) {
		return false
	}
	fd, err := unix.Socket(unix.AF_UNIX, unix.SOCK_STREAM, 0)
	if err != nil {
		return false
	}
	defer unix.Close(fd)
	if err := unix.SetNonblock(fd, true); err != nil {
		return false
	}
	err = unix.Connect(fd, &unix.SockaddrUnix{Name: path})
	return err == nil || errors.Is(err, unix.EAGAIN) || errors.Is(err, unix.EINPROGRESS)
}
