package application

import (
	"context"
	"fmt"
	"sync"
	"time"

	"spwn.sh/core/engine/engine/contract"
	needing "spwn.sh/core/engine/findings/contract"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/secret"
)

// value: how long an act runs before the engine tells its end: a shorter one ends while the owner still looks.
const Long = 30 * time.Second

// value: how often a watch of the notices reads the needs again, beside the reading after each act that ended.
const Every = 30 * time.Second

// value: the most bytes of a need's words a notice carries.
const said = 240

// value: how many notices a watch holds before it reads them; past that, neither an act that ends nor a reading of
// the needs ever waits on a watch.
const held = 16

// value: what the engine tells the owner, to every watch of `engine.notices`: the acts that ran long as they end,
// and the needs that were not there when the last reading was made.
type Notices struct {
	// value: the needs of the owner as `needs.list` answers them, the cleared ones left out.
	Needs func(ctx context.Context) ([]needing.Need, error)
	Every time.Duration

	mutex    sync.Mutex
	watching map[*watch]struct{}
	wake     chan struct{}
	stop     context.CancelFunc
}

// value: one watch of the notices: what it holds unread, and the ids of the needs at the last reading it took part
// in, nil before its first.
type watch struct {
	told  chan contract.Notice
	known map[string]bool
}

// invariant: an act that ended is told when it ran `Long` or longer, in declared words alone: the name of its call, how
// it ended and the code of its failure, never its input, its answer or the sentence of its failure, so nothing it was
// handed reaches a notification. A shorter act is not told.
func Told(name string, took time.Duration, err error) (contract.Notice, bool) {
	if took < Long {
		return contract.Notice{}, false
	}
	ended := "is done"
	if err != nil {
		known := failure.From(err)
		ended = "failed: " + string(known.Mode.Code)
		if known.Mode.Type == failure.Refused {
			ended = "was refused: " + string(known.Mode.Code)
		}
	}
	return contract.Notice{Kind: contract.ActEnded, Title: "A long act ended", Body: name + " " + ended + ", after " + lasted(took)}, true
}

func lasted(took time.Duration) string {
	if took < time.Minute {
		return fmt.Sprintf("%d s", int(took.Seconds()))
	}
	return fmt.Sprintf("%d min", int(took.Minutes()))
}

// invariant: a need is told by its id at the first reading that lists it after one that did not; the needs there when
// the watch opened are the owner's already, and are not told, and one that left and came back is told again. Its
// words pass the screen of secrets and are cut to `said` bytes, on a whole character.
func toldNeed(need needing.Need) contract.Notice {
	body := secret.Kept(need.Machine + ": " + need.Says)
	if len(body) > said {
		cut := said
		for cut > 0 && body[cut]&0xC0 == 0x80 {
			cut--
		}
		body = body[:cut] + "…"
	}
	return contract.Notice{Kind: contract.NewNeed, Title: "Spwn needs you", Body: body}
}

// value: what the engine hands the notices of every act that ended: the name of its call, how long it ran, and what it
// ended on. It never waits on a watch: a watch that holds `held` notices unread loses the next.
func (n *Notices) Ended(name string, took time.Duration, err error) {
	notice, long := Told(name, took, err)
	n.mutex.Lock()
	defer n.mutex.Unlock()
	if long {
		for watch := range n.watching {
			tell(watch, notice)
		}
	}
	n.again()
}

// value: what a part of the engine tells the owner, to every watch, as it is handed. It never waits on a watch.
func (n *Notices) Tell(notice contract.Notice) {
	n.mutex.Lock()
	defer n.mutex.Unlock()
	for watch := range n.watching {
		tell(watch, notice)
	}
}

func tell(watch *watch, notice contract.Notice) {
	select {
	case watch.told <- notice:
	default:
	}
}

// value: asks the one reader for a reading, under the lock; a reading already asked for is enough.
func (n *Notices) again() {
	select {
	case n.wake <- struct{}{}:
	default:
	}
}

// invariant: the needs are read by one reader for every watch, so as many windows as watch cost one reading per tick
// and per act that ended. It runs while one watch at least is open, and reads at once as it starts and as a watch
// opens, which is that watch's first reading.
func (n *Notices) open(ctx context.Context) *watch {
	opened := &watch{told: make(chan contract.Notice, held)}
	n.mutex.Lock()
	defer n.mutex.Unlock()
	if n.watching == nil {
		n.watching = map[*watch]struct{}{}
	}
	n.watching[opened] = struct{}{}
	if n.Needs == nil {
		return opened
	}
	if n.stop != nil {
		n.again()
		return opened
	}
	reading, stop := context.WithCancel(context.WithoutCancel(ctx))
	n.wake = make(chan struct{}, 1)
	n.stop = stop
	go n.reader(reading, n.wake)
	return opened
}

func (n *Notices) close(closed *watch) {
	n.mutex.Lock()
	defer n.mutex.Unlock()
	delete(n.watching, closed)
	if len(n.watching) == 0 && n.stop != nil {
		n.stop()
		n.stop = nil
		n.wake = nil
	}
}

func (n *Notices) reader(ctx context.Context, wake <-chan struct{}) {
	every := n.Every
	if every <= 0 {
		every = Every
	}
	ticker := time.NewTicker(every)
	defer ticker.Stop()
	for {
		n.read(ctx)
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		case <-wake:
		}
	}
}

// invariant: a watch answers until it is ended, and never fails: a reading of the needs that fails tells nothing and
// keeps the ids each watch knew, so a need is never told twice for a reading that failed between.
func (n *Notices) Watch(ctx context.Context, _ contract.NoInput, each func(contract.Notice)) error {
	watch := n.open(ctx)
	defer n.close(watch)
	for {
		select {
		case <-ctx.Done():
			return nil
		case notice := <-watch.told:
			each(notice)
		}
	}
}

func (n *Notices) read(ctx context.Context) {
	needs, err := n.Needs(ctx)
	if err != nil {
		return
	}
	listed := make(map[string]bool, len(needs))
	for _, need := range needs {
		listed[need.ID] = true
	}
	n.mutex.Lock()
	defer n.mutex.Unlock()
	for watch := range n.watching {
		if watch.known != nil {
			for _, need := range needs {
				if !watch.known[need.ID] {
					tell(watch, toldNeed(need))
				}
			}
		}
		watch.known = listed
	}
}
