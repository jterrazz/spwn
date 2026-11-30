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

// value: how many notices a watch holds before it reads them; past that, an act that ends never waits on a watch.
const held = 16

// value: what the engine tells the owner, to every watch of `engine.notices`: the acts that ran long as they end,
// and the needs that were not there when the last reading was made.
type Notices struct {
	// value: the needs of the owner as `needs.list` answers them, the cleared ones left out.
	Needs func(ctx context.Context) ([]needing.Need, error)
	Every time.Duration

	mutex    sync.Mutex
	watching map[chan contract.Notice]struct{}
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
// the watch opened are the owner's already, and are not told, and one that left and came back is told again. Its words pass the screen of secrets and are cut to `said`
// bytes, on a whole character.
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
	for watch := range n.watching {
		if long {
			select {
			case watch <- notice:
			default:
			}
		}
		select {
		case watch <- contract.Notice{}:
		default:
		}
	}
}

func (n *Notices) open() chan contract.Notice {
	watch := make(chan contract.Notice, held)
	n.mutex.Lock()
	defer n.mutex.Unlock()
	if n.watching == nil {
		n.watching = map[chan contract.Notice]struct{}{}
	}
	n.watching[watch] = struct{}{}
	return watch
}

func (n *Notices) close(watch chan contract.Notice) {
	n.mutex.Lock()
	defer n.mutex.Unlock()
	delete(n.watching, watch)
}

// invariant: a watch answers until it is ended, and never fails: a reading of the needs that fails tells nothing and
// keeps the ids it knew, so a need is never told twice for a reading that failed between.
func (n *Notices) Watch(ctx context.Context, _ contract.NoInput, each func(contract.Notice)) error {
	watch := n.open()
	defer n.close(watch)
	known := map[string]bool{}
	n.read(ctx, known, nil)
	every := n.Every
	if every <= 0 {
		every = Every
	}
	ticker := time.NewTicker(every)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return nil
		case <-ticker.C:
			n.read(ctx, known, each)
		case notice := <-watch:
			if notice.Kind != "" {
				each(notice)
				continue
			}
			n.read(ctx, known, each)
		}
	}
}

func (n *Notices) read(ctx context.Context, known map[string]bool, each func(contract.Notice)) {
	if n.Needs == nil {
		return
	}
	needs, err := n.Needs(ctx)
	if err != nil {
		return
	}
	listed := map[string]bool{}
	for _, need := range needs {
		listed[need.ID] = true
		if !known[need.ID] && each != nil {
			each(toldNeed(need))
		}
	}
	clear(known)
	for id := range listed {
		known[id] = true
	}
}
