package gateway

import "time"

// value: where the command line says, before an answer, the machine `use` pointed this terminal at, and since when.
type Header interface {
	Working(machine string, since time.Time)
}
