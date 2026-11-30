package domain

// value: one time Spwn tried to bring a server back: when, in seconds since 1970, and whether the machine started.
type Restart struct {
	At      int64 `json:"at"`
	Started bool  `json:"started"`
}

// value: the waits between two tries to bring a server back, in seconds, each try after the one before waiting the
// next, the last held for every try after it.
var Waits = []int64{5, 10, 20, 40, 60}

// value: the window the tries of a loop are counted in, in seconds, and how many make one.
const (
	LoopWindow = 10 * 60
	LoopBudget = 5
)

// invariant: only the tries of the window that ends at `at` count, never the ones since the Mac started, so a server
// steady for ten minutes is tried at once again.
func Recent(restarts []Restart, at int64) []Restart {
	var recent []Restart
	for _, restart := range restarts {
		if since := at - restart.At; since >= 0 && since < LoopWindow {
			recent = append(recent, restart)
		}
	}
	return recent
}

// invariant: a server is tried again only once the wait after its last try is over: the first try of a window at once,
// then 5 s, 10 s, 20 s, 40 s, then 60 s for every try after; so tries never come faster than one in five seconds,
// and a loop is tried once a minute.
func Due(restarts []Restart, at int64) bool {
	recent := Recent(restarts, at)
	if len(recent) == 0 {
		return true
	}
	wait := Waits[min(len(recent), len(Waits))-1]
	return at >= recent[len(recent)-1].At+wait
}

// invariant: a server is in a loop when its window holds five tries or more.
func Looping(restarts []Restart, at int64) bool {
	return len(Recent(restarts, at)) >= LoopBudget
}
