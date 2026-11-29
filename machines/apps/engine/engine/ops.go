package engine

import (
	"path"
	"strconv"
	"strings"
	"time"

	model "github.com/jterrazz/studio-station/apps/engine/machines"
)

type Hello struct {
	Version    string    `json:"version"`
	PID        int       `json:"pid"`
	StartedAt  time.Time `json:"started_at"`
	Executable string    `json:"executable,omitempty"`
	// value: the names of the Registry's calls this engine serves, never its own.
	Calls []string `json:"calls,omitempty"`
	// value: the abilities of its own calls it serves (engine.Abilities);
	// none from an engine older than the field.
	Abilities []string `json:"abilities,omitempty"`
	Page      int      `json:"page,omitempty"`
	// value: how its Mac stands with macOS's Local Network approval of
	// station, as the engine last read it; empty where it cannot tell.
	LocalNetwork model.LocalNetwork `json:"local_network,omitempty"`
	Agent        model.Agent        `json:"agent,omitzero"`
	// value: the head of the device book this engine holds,
	// "<generation> <digest>", the one it read first or wrote last, "0 "
	// for a book never written; empty before it read the book, and on a
	// machine with none.
	Book string `json:"book,omitempty"`
	// value: how the book on disk stands with the head this engine holds:
	// empty when it is that one; changed outside Spwn, or not checked yet
	// for a login keychain unreadable since the engine started; or its file
	// unreadable, or written by a newer Spwn, refused and written over by
	// nothing; any way trusted for nothing.
	BookState BookState `json:"book_state,omitempty"`
	// value: each other Mac whose stream names what is not its own, as
	// this engine refuses it; none while every Mac says its own alone.
	Refused []Refused `json:"refused,omitempty"`
}

type Refused struct {
	// value: what this engine refuses of one other Mac's stream.
	Mac string `json:"mac"`
	// value: the keys of that stream refused since that Mac is known to
	// this engine, each once, a count that Mac never lowers; with Repeats,
	// the refusals: past the keys this engine remembers of a Mac, and for
	// what is no key at all, a key refused again counts again. Absent a day
	// after the last refusal.
	Keys    int  `json:"keys,omitempty"`
	Repeats bool `json:"repeats,omitempty"`
	// value: why the last of them was refused, in the engine's words, and
	// when; why names a family or a Mac, never a key or a value.
	Why string    `json:"why,omitempty"`
	At  time.Time `json:"at,omitzero"`
	// value: the other Macs that list a VM under a name this Mac lists
	// too, so neither's VM of that name is copied.
	Both []string `json:"both,omitempty"`
	// value: that Mac lists a VM under a name a VM of this engine's Mac
	// has, so its VM of that name is not copied.
	Mine bool `json:"mine,omitempty"`
}

func (r Refused) Text(thisMac string) string {
	// invariant: one sentence per Mac, in the owner's words, with the count
	// and never a key.
	switch {
	case r.Keys == 0 && len(r.Both) == 0:
		return r.Mac + " has a VM named as one of " + thisMac + "'s"
	case r.Keys == 0:
		return r.Mac + " and " + strings.Join(r.Both, ", ") + " have a VM of the same name"
	case r.Repeats:
		return r.Mac + " tried " + strconv.Itoa(r.Keys) + " times to write things that are not its own"
	case r.Keys == 1:
		return r.Mac + " tried to write 1 thing that is not its own"
	}
	return r.Mac + " tried to write " + strconv.Itoa(r.Keys) + " things that are not its own"
}

func (r Refused) Detail(thisMac string) string {
	var said []string
	if r.Keys > 0 {
		said = append(said, "None was written. The last was refused because "+r.Why+". Update Spwn on "+r.Mac+", or forget that Mac if it goes on.")
	}
	if len(r.Both) > 0 {
		said = append(said, "A VM of the same name on "+r.Mac+" and "+strings.Join(r.Both, ", ")+" is shown for neither, until one has another name.")
	}
	if r.Mine {
		said = append(said, "A VM of "+r.Mac+" named as one of "+thisMac+"'s is not shown, until one has another name.")
	}
	return strings.Join(said, " ")
}

type BookState string

const (
	BookKept       BookState = ""
	BookChanged    BookState = "changed"
	BookUnchecked  BookState = "unchecked"
	BookUnreadable BookState = "unreadable"
	BookNewer      BookState = "newer"
)

func (BookState) Enum() []string {
	return []string{string(BookKept), string(BookChanged), string(BookUnchecked), string(BookUnreadable), string(BookNewer)}
}

type VMView struct {
	Name   string `json:"name"`
	State  string `json:"state"`
	RunPID int    `json:"run_pid"`
	// value: the process that holds its guest on this Mac, 0 while none does.
	Holder int    `json:"holder,omitempty"`
	Guest  string `json:"guest"`
	IP     string `json:"ip"`
	Detail string `json:"detail"`
	// value: its ssh connection opened, whether station's guest answers on
	// it or not; a server's restarts and health check.
	SSH      bool              `json:"ssh,omitempty"`
	Restarts model.Restarts    `json:"restarts,omitzero"`
	Check    model.CheckStatus `json:"check,omitzero"`
	// value: when its run began, while it runs.
	BootAt time.Time `json:"boot_at,omitzero"`
	// value: a server's last check runs (SPEC B5.4), and the health step its
	// restart runs now, nil when none runs (B5.11).
	Latency []model.LatencyPoint `json:"latency,omitempty"`
	Restart *model.RestartWalk   `json:"restart,omitempty"`
	// value: why a server is down, and the last lines its console kept
	// then (SPEC B5.5); empty while it is up.
	Cause     string   `json:"cause,omitempty"`
	LastLines []string `json:"last_lines,omitempty"`
	// value: when the create that made it made it ready (SPEC B5.10).
	ReadyAt time.Time `json:"ready_at,omitzero"`
	// value: how a running workspace stands with its file, as the drift
	// job last read it since its boot; nil before that reading.
	Drift *model.KeptDrift `json:"drift,omitempty"`
	// value: what refused its guest's last connection, while nothing has
	// connected since; empty when nothing did.
	Blocked model.GuestBlock `json:"blocked,omitempty"`
	// value: what its guest's last dial met, while nothing has connected
	// since; empty when nothing failed.
	GuestError string `json:"guest_error,omitempty"`
	// value: why its engine stopped its run before its guest connected, its
	// lockdown having failed, until its next run; nil otherwise.
	Lockdown *model.LockdownFailure `json:"lockdown,omitempty"`
}

func SocketPath(state string) string { return path.Join(state, "engine.sock") }

func LogPath(state string) string { return path.Join(state, "logs", "engine.log") }

const (
	// value: what a read of the engine's log keeps: its last lines, from the
	// last bytes of its file, which launchd's output only grows.
	LogLines = 500
	LogBytes = 256 * 1024
	// value: what the engine says when its log holds no line.
	LogEmpty = "The engine has written no line here yet."
)

type Log struct {
	Lines []string
	// value: why Lines is empty, in the engine's words; absent otherwise.
	Empty string `json:",omitempty"`
}

func LogOf(tail []byte, cut bool) Log {
	// invariant: the last LogLines non-blank lines of the tail; a tail cut
	// inside a line (the file is longer than LogBytes) drops its first,
	// partial line.
	lines := strings.Split(string(tail), "\n")
	if cut && len(lines) > 0 {
		lines = lines[1:]
	}
	kept := make([]string, 0, min(len(lines), LogLines))
	for _, line := range lines {
		if line = strings.TrimRight(line, "\r"); strings.TrimSpace(line) != "" {
			kept = append(kept, line)
		}
	}
	if len(kept) > LogLines {
		kept = kept[len(kept)-LogLines:]
	}
	if len(kept) == 0 {
		return Log{Lines: []string{}, Empty: LogEmpty}
	}
	return Log{Lines: kept}
}

func ChildrenDir(state string) string { return path.Join(state, "children") }

type AwakeIn struct {
	Lid     bool `json:"lid,omitempty"`
	Battery bool `json:"battery,omitempty"`
	// value: seconds.
	For int    `json:"for,omitempty"`
	By  string `json:"by,omitempty"`
	// value: the end asked (until 17:00), which wins over For.
	Until *time.Time `json:"until,omitempty"`
}
