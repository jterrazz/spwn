package fake

import "time"

// value: a clock held in memory: it says the time it was set to, then moves on by its step.
type Clock struct {
	At   time.Time
	Step time.Duration
}

func (c *Clock) Now() time.Time {
	now := c.At
	c.At = c.At.Add(c.Step)
	return now
}
