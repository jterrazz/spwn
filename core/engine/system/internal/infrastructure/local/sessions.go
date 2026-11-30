package local

import (
	"errors"

	"golang.org/x/sys/unix"

	"spwn.sh/core/engine/system/contract"
)

// value: the sessions of the terminals of this computer, read from the system itself.
type Sessions struct{}

// value: the streams a session is read from, standard input then the stream of errors: standard output is the one a
// pipe most often takes.
var sessionStreams = []int{0, 2}

func (Sessions) Here() (contract.Session, bool) {
	id, err := unix.Getsid(0)
	if err != nil {
		return contract.Session{}, false
	}
	for _, fd := range sessionStreams {
		if _, err := unix.IoctlGetTermios(fd, termiosRead); err != nil {
			continue
		}
		var stat unix.Stat_t
		if unix.Fstat(fd, &stat) != nil {
			continue
		}
		return contract.Session{ID: id, Device: uint64(stat.Rdev)}, true
	}
	return contract.Session{}, false
}

func (Sessions) Alive(id int) bool {
	if id <= 0 {
		return false
	}
	err := unix.Kill(id, 0)
	return err == nil || errors.Is(err, unix.EPERM)
}
