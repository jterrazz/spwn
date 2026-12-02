package process

import "time"

// value: the clock of this process.
type Clock struct{}

func (Clock) Now() time.Time { return time.Now() }
