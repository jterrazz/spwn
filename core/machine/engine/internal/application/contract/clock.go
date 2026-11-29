package contract

import "time"

// value: the clock of the program: the one place the time is read, which every job is told.
type Clock interface {
	Now() time.Time
}
