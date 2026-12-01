package engine

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net"
	"os"
	"os/signal"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"syscall"
	"time"

	"golang.org/x/sys/unix"

	core "spwn.sh/core/engine/engine"
	"spwn.sh/core/engine/engine/contract"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/configuration"
	"spwn.sh/core/kernel/failure"
)

var (
	Held = failure.Mode{
		Code:   "engine.held",
		Type:   failure.Refused,
		When:   "another engine answers on this socket",
		Repair: "quit the Spwn Next that holds it, or wait for it to end, then open it again",
	}
	Foreign = failure.Mode{
		Code:   "engine.foreign",
		Type:   failure.Refused,
		When:   "a folder the engine works in is not spwn-next's own",
		Repair: "move aside what stands at that place, then open Spwn again: the engine makes its own folder there",
	}
	Unplaced = failure.Mode{
		Code:   "engine.unplaced",
		Type:   failure.Failed,
		When:   "the engine has no place to answer on",
		Repair: "set HOME to an absolute path, written clean and short enough that the socket's path holds under 104 bytes, then open Spwn again",
	}
)

// value: the bytes a socket's path may not reach on every system the engine runs on: macOS's 104, its end included,
// the smallest. The engine binds on a bare name, but whoever asks it dials the whole path.
const socketBytes = 104

// value: the engine as the program runs it while it is open: the calls it answers, the folder of the program's
// state its socket lies in, empty when the home gives none, the folder of the program's data the folder of its
// machines lies in, held for this engine's own machines, and the stream whose end closes it.
type Process struct {
	Calls []call.Handler
	State string
	Data  string
	Held  io.Reader
	// value: what the calls of the engine's own life ask of this process; none for an engine nothing asks to end.
	Life *Life
	// value: the opening of the memory in the folder the engine holds, by its descriptor; none opens nothing.
	Remember func(ctx context.Context, folder int) (closed func() error, err error)
	// value: what keeps a line of the journal for an act that ended, by the name of its call; none keeps nothing.
	Keep func(ctx context.Context, name string, err error) error
	// value: what is handed every act that ended: the name of its call, how long it ran once it ran alone, and what it
	// ended on; none is handed nothing.
	Ended func(name string, took time.Duration, err error)
	// value: the clock an act is timed on; none reads the Mac's.
	Clock func() time.Time
	// value: what gives back the rights of an administrator a child of a plan may have left when it was killed before
	// its end; none gives back nothing.
	Forget func(ctx context.Context) error
	// value: what the parts set right as the engine opens, once its memory is open; none sets nothing. What it refuses
	// is written in the log, and the engine opens all the same.
	Open func(ctx context.Context) error
	// value: what the parts let go as the engine ends, which it waits for before it exits; none lets go nothing.
	End func(ctx context.Context)
	// value: the ssh agent served on `agent.sock` beside the engine's socket, over each connection of its own user;
	// none serves no agent.
	Agent func(ctx context.Context, conn io.ReadWriter) error
	// value: the user the peer of a connection to the engine or to the agent runs as, as the kernel says it; none reads
	// no peer, so neither answers any.
	Peer func(raw syscall.RawConn) (int, error)
}

// value: what a run that ended on a restart answers, for its face to start the engine again in the same process.
var Again = errors.New("the engine ends to start again")

// value: the log the engine writes in its own folder, and the one it moved aside when that grew past `logBytes`.
const (
	logFolder = "logs"
	logFile   = "engine.log"
	logOlder  = "engine.1.log"
	logBytes  = 1 << 20
)

func (p Process) socket() string { return filepath.Join(p.State, configuration.Socket) }

// value: what a file is, whatever its name: the device it is on and its number there.
type identity struct {
	dev uint64
	ino uint64
}

func of(st unix.Stat_t) identity { return identity{dev: uint64(st.Dev), ino: st.Ino} }

// invariant: the engine lives as long as the stream it is handed stays open, which is the stdin Spwn Next holds:
// whatever way the parent ends, the pipe closes and the engine ends with it; SIGTERM ends it the same way. A socket
// whose path reaches `socketBytes` refuses it before anything, since no one could dial it. It works
// in one folder it holds by a descriptor, `trusted`, and in no other: it moves its process into that folder by the
// descriptor before anything else runs, and stays there; its lock, its socket and their removal are reached through
// that descriptor or by a bare name in it, never through a path. It takes the lock before it binds, and a second engine is
// refused that lock with the pid that holds it. A socket that still answers at its place is another's and refuses
// it, and so does anything there that is no socket: it removes only a socket that answers nobody. It binds the
// socket 0600, writes its pid in the lock once the socket is bound and nothing refused it, answers one connection per call, and removes its socket
// when it ends. What refused it is returned, for its face to tell. Before anything, it gives back once the rights
// of an administrator a killed child of a plan may have left; one it could not give back refuses it. Once open, the
// parts set right what an engine killed before them left set, and however it ends, it waits for them to let go.
func (p Process) Run(ctx context.Context) error {
	if p.Forget != nil {
		if err := p.Forget(ctx); err != nil {
			return err
		}
	}
	if p.State == "" {
		return Unplaced.Of("")
	}
	if named := len(p.socket()); named >= socketBytes {
		return Unplaced.Of(p.socket() + ": " + strconv.Itoa(named) + " bytes, and a socket's path holds fewer")
	}
	came, err := unix.Open(".", unix.O_RDONLY|unix.O_DIRECTORY|unix.O_CLOEXEC, 0)
	if err != nil {
		return Unplaced.Because(".", err)
	}
	defer unix.Close(came)
	defer unix.Fchdir(came)
	if refused := p.looked(); refused != nil {
		return refused
	}
	folder, refused := p.trusted(true)
	if refused != nil {
		return refused
	}
	defer unix.Close(folder)
	if err := unix.Fchdir(folder); err != nil {
		return Unplaced.Because(p.State, err)
	}
	lock, refused := p.locked(folder)
	if refused != nil {
		return refused
	}
	defer lock.Close()
	if err := unix.Flock(int(lock.Fd()), unix.LOCK_EX|unix.LOCK_NB); err != nil {
		holder, _ := io.ReadAll(lock)
		return Held.Of(p.socket() + ": pid " + strings.TrimSpace(string(holder)))
	}
	defer unix.Flock(int(lock.Fd()), unix.LOCK_UN)
	if refused := p.stale(folder); refused != nil {
		return refused
	}
	log, refused := p.logged(folder)
	if refused != nil {
		return refused
	}
	defer log.Close()
	if refused := p.housed(); refused != nil {
		return refused
	}
	if p.Remember != nil {
		closed, err := p.Remember(ctx, folder)
		if err != nil {
			return err
		}
		defer func() { _ = closed() }()
	}
	listener, made, refused := p.opened(folder, lock)
	if refused != nil {
		return refused
	}
	defer p.unbound(folder, listener, made)
	ctx, stop := signal.NotifyContext(ctx, syscall.SIGTERM, syscall.SIGINT)
	defer stop()
	ctx, end := context.WithCancel(ctx)
	defer end()
	go func() {
		_, _ = io.Copy(io.Discard, p.Held)
		end()
	}()
	write(log, "engine", "opened, pid "+strconv.Itoa(os.Getpid()))
	unagent, err := p.agent(ctx, folder)
	if err != nil {
		write(log, "engine", "the agent of ssh has no socket: "+err.Error())
	} else {
		defer unagent()
	}
	if p.Open != nil {
		if err := p.Open(ctx); err != nil {
			write(log, "engine", err.Error())
		}
	}
	if p.End != nil {
		defer p.End(context.WithoutCancel(ctx))
	}
	p.Life.hold()
	asked := make(chan struct{})
	watching, unwatch := context.WithCancel(ctx)
	defer unwatch()
	var taken sync.WaitGroup
	go p.serve(ctx, watching, listener, log, &taken, asked)
	select {
	case <-ctx.Done():
		write(log, "engine", "closed")
		return nil
	case <-asked:
	}
	_ = listener.Close()
	unwatch()
	taken.Wait()
	if p.Life.again() {
		write(log, "engine", "restarting, pid "+strconv.Itoa(os.Getpid()))
		return Again
	}
	write(log, "engine", "quit")
	return nil
}

// invariant: the log is opened in the trusted folder through its descriptor: the folder `logs` made 0700 by
// `Mkdirat` and opened with no link followed, then the file appended to, made 0600 and opened with no link followed;
// each descriptor must say its owner's alone, a folder at 0700 and a regular file of one name. A log that grew past
// `logBytes` is moved aside to `logOlder` first, through the same descriptor.
func (p Process) logged(folder int) (*os.File, *failure.Error) {
	if err := unix.Mkdirat(folder, logFolder, 0o700); err != nil && !errors.Is(err, unix.EEXIST) {
		return nil, Unplaced.Because(p.State, err)
	}
	logs, refused := within(folder, logFolder, p.State)
	if refused != nil {
		return nil, refused
	}
	defer unix.Close(logs)
	var was unix.Stat_t
	if unix.Fstatat(logs, logFile, &was, unix.AT_SYMLINK_NOFOLLOW) == nil && was.Mode&unix.S_IFMT == unix.S_IFREG && was.Size > logBytes {
		if err := unix.Renameat(logs, logFile, logs, logOlder); err != nil {
			return nil, Unplaced.Because(p.State, err)
		}
	}
	fd, err := unix.Openat(logs, logFile, unix.O_WRONLY|unix.O_APPEND|unix.O_CREAT|unix.O_NOFOLLOW|unix.O_CLOEXEC, 0o600)
	if errors.Is(err, unix.ELOOP) {
		return nil, Foreign.Of(p.State + ": " + logFolder + "/" + logFile + " is a link")
	}
	if err != nil {
		return nil, Unplaced.Because(p.State, err)
	}
	if !own(fd, unix.S_IFREG) {
		_ = unix.Close(fd)
		return nil, Foreign.Of(p.State + ": " + logFolder + "/" + logFile + " is not a log of its own")
	}
	return os.NewFile(uintptr(fd), filepath.Join(p.State, logFolder, logFile)), nil
}

// invariant: the folder of the machines is read before the engine writes anything, and nothing is made to read it:
// the folder of the program's data is held to all that `trusted` holds the folder of the state to, and the folder of
// the machines inside it, opened through its descriptor with no link followed, must be its owner's alone at 0700. A
// folder not made yet is no failure; anything else refuses the engine before any effect.
func (p Process) looked() *failure.Error {
	if p.Data == "" {
		return nil
	}
	data := Process{State: p.Data}
	folder, refused := data.trusted(false)
	if refused != nil || folder < 0 {
		return refused
	}
	defer unix.Close(folder)
	machines, refused := within(folder, configuration.Machines, p.Data)
	if refused != nil {
		if errors.Is(refused.Cause, unix.ENOENT) {
			return nil
		}
		return refused
	}
	_ = unix.Close(machines)
	return nil
}

// invariant: the folder of this engine's own machines is made with the checks of the folder of
// the state: the folder of the program's data made and held by `trusted`, then the folder of the machines made 0700
// in it by `Mkdirat` and opened through its descriptor with no link followed, its owner's alone at 0700. Anything else
// refuses the engine before any call runs, so no machine is ever run in a folder that is not this engine's own.
func (p Process) housed() *failure.Error {
	if p.Data == "" {
		return nil
	}
	data := Process{State: p.Data}
	folder, refused := data.trusted(true)
	if refused != nil {
		return refused
	}
	defer unix.Close(folder)
	if err := unix.Mkdirat(folder, configuration.Machines, 0o700); err != nil && !errors.Is(err, unix.EEXIST) {
		return Unplaced.Because(p.Data, err)
	}
	machines, refused := within(folder, configuration.Machines, p.Data)
	if refused != nil {
		return refused
	}
	_ = unix.Close(machines)
	return nil
}

// value: one line of the log: the time, the part of the program it is about, and what it says, tab apart; a line
// that cannot be written is lost, and the engine goes on.
func write(log io.Writer, from, says string) {
	_, _ = io.WriteString(log, time.Now().UTC().Format(time.RFC3339)+"\t"+from+"\t"+says+"\n")
}

// invariant: the folder of the program's state is made as the engine makes it, and held to all `trusted` holds it to,
// for the command line that keeps files of its own there with no engine: the engine that opens after finds its own
// folder. No lock is taken; the one thing made in it is the folder named below, one name, made from the folder held
// and closed to others, or kept as it is when it is there.
func Placed(state, below string) error {
	if state == "" || below == "" || below == "." || below == ".." || strings.Contains(below, "/") {
		return Unplaced.Of(filepath.Join(state, below))
	}
	folder, refused := Process{State: state}.trusted(true)
	if refused != nil {
		return refused
	}
	if err := unix.Mkdirat(folder, below, 0o700); err != nil && !errors.Is(err, unix.EEXIST) {
		_ = unix.Close(folder)
		return Unplaced.Because(filepath.Join(state, below), err)
	}
	return unix.Close(folder)
}

// invariant: with no engine, a reader holds the engine's folder as the engine does, and makes nothing in the home: a
// folder or a lock that is not there reads as nothing, handed -1. It takes the engine's lock shared before it reads,
// so no engine opens the memory meanwhile, and a lock an engine holds refuses it as it refuses a second engine. It
// moves into the folder by its descriptor, anything the database makes there is made at 0600, and once done it
// releases the lock and goes back to the folder it worked in.
func Recall(ctx context.Context, state string, read func(ctx context.Context, folder int) ([]call.Handler, func() error, error)) ([]call.Handler, func(), error) {
	p := Process{State: state}
	if state == "" {
		return nil, nil, Unplaced.Of("")
	}
	folder, refused := p.trusted(false)
	if refused != nil {
		return nil, nil, refused
	}
	if folder < 0 {
		return nothing(ctx, read)
	}
	lock, refused := p.shared(folder)
	if refused != nil || lock == nil {
		_ = unix.Close(folder)
		if refused != nil {
			return nil, nil, refused
		}
		return nothing(ctx, read)
	}
	back, err := unix.Open(".", unix.O_RDONLY|unix.O_DIRECTORY|unix.O_CLOEXEC, 0)
	if err != nil {
		_ = lock.Close()
		_ = unix.Close(folder)
		return nil, nil, Unplaced.Because(state, err)
	}
	mask := unix.Umask(0o077)
	done := func(closed func() error) func() {
		return func() {
			if closed != nil {
				_ = closed()
			}
			unix.Umask(mask)
			_ = unix.Fchdir(back)
			_ = unix.Close(back)
			_ = lock.Close()
			_ = unix.Close(folder)
		}
	}
	if err := unix.Fchdir(folder); err != nil {
		done(nil)()
		return nil, nil, Unplaced.Because(state, err)
	}
	calls, closed, err := read(ctx, folder)
	if err != nil {
		done(nil)()
		return nil, nil, err
	}
	return calls, done(closed), nil
}

func nothing(ctx context.Context, read func(ctx context.Context, folder int) ([]call.Handler, func() error, error)) ([]call.Handler, func(), error) {
	calls, closed, err := read(ctx, -1)
	if err != nil {
		return nil, nil, err
	}
	return calls, func() { _ = closed() }, nil
}

// invariant: the lock a reader takes is opened through the descriptor, read-only, with no link followed, and must be
// a regular file of its owner with one name; it is taken shared, and a lock not there is none.
func (p Process) shared(folder int) (*os.File, *failure.Error) {
	fd, err := unix.Openat(folder, configuration.Lock, unix.O_RDONLY|unix.O_NOFOLLOW|unix.O_CLOEXEC, 0)
	switch {
	case errors.Is(err, unix.ENOENT):
		return nil, nil
	case errors.Is(err, unix.ELOOP):
		return nil, Foreign.Of(p.State + ": " + configuration.Lock + " is a link")
	case err != nil:
		return nil, Unplaced.Because(p.State, err)
	}
	lock := os.NewFile(uintptr(fd), filepath.Join(p.State, configuration.Lock))
	var st unix.Stat_t
	if err := unix.Fstat(fd, &st); err != nil {
		_ = lock.Close()
		return nil, Unplaced.Because(p.State, err)
	}
	if st.Mode&unix.S_IFMT != unix.S_IFREG || st.Uid != uint32(os.Getuid()) || st.Nlink != 1 {
		_ = lock.Close()
		return nil, Foreign.Of(p.State + ": " + configuration.Lock + " is not a lock of its own")
	}
	if err := unix.Flock(fd, unix.LOCK_SH|unix.LOCK_NB); err != nil {
		holder, _ := io.ReadAll(lock)
		_ = lock.Close()
		return nil, Held.Of(p.socket() + ": pid " + strings.TrimSpace(string(holder)))
	}
	return lock, nil
}

// invariant: the folder of the program's state is trusted by what it is, never by its name. It is made with `Mkdir`
// where the home puts it, the parents it lacks made first, then opened with no link followed, and its descriptor
// says the rest: a folder, its owner's alone at 0700; its parents, walked up by `..` from it, are the folders of the
// home's `.local/state` (`.local/share` for the folder of its data) and `.local` themselves, then the home; and none
// of its parents up to the root is a folder
// of another program's state, the released Spwn's first, each known by its device and its number. Anything else
// refuses the engine, and the descriptor is closed. A reader that makes nothing is handed -1 for a folder not there.
func (p Process) trusted(making bool) (int, *failure.Error) {
	state := filepath.Dir(p.State)
	local := filepath.Dir(state)
	for _, at := range []string{local, state, p.State} {
		info, err := os.Lstat(at)
		if err == nil && at != p.State && !info.IsDir() {
			return -1, Foreign.Of(p.State + ": " + at + " is not a folder")
		}
		if errors.Is(err, os.ErrNotExist) && !making {
			return -1, nil
		}
		if err != nil && !errors.Is(err, os.ErrNotExist) {
			return -1, Unplaced.Because(at, err)
		}
	}
	if making {
		if err := os.MkdirAll(state, 0o700); err != nil {
			return -1, Unplaced.Because(state, err)
		}
		if err := os.Mkdir(p.State, 0o700); err != nil && !errors.Is(err, os.ErrExist) {
			return -1, Unplaced.Because(p.State, err)
		}
	}
	return p.held()
}

// invariant: the folder of the program's state, made already, opened with no link followed and held to all that
// `trusted` says of it, without writing anything.
func (p Process) held() (int, *failure.Error) {
	state := filepath.Dir(p.State)
	local := filepath.Dir(state)
	folder, err := unix.Open(p.State, unix.O_RDONLY|unix.O_DIRECTORY|unix.O_NOFOLLOW|unix.O_CLOEXEC, 0)
	if errors.Is(err, unix.ELOOP) || errors.Is(err, unix.ENOTDIR) {
		return -1, Foreign.Of(p.State + ": a link, or no folder")
	}
	if err != nil {
		return -1, Unplaced.Because(p.State, err)
	}
	if refused := p.known(folder, []string{state, local}, filepath.Dir(local)); refused != nil {
		_ = unix.Close(folder)
		return -1, refused
	}
	return folder, nil
}

func (p Process) known(folder int, parents []string, home string) *failure.Error {
	var self unix.Stat_t
	if err := unix.Fstat(folder, &self); err != nil {
		return Unplaced.Because(p.State, err)
	}
	if !ours(self, unix.S_IFDIR) {
		return Foreign.Of(p.State + ": not yours alone with mode 0700")
	}
	var want []identity
	for _, at := range parents {
		var st unix.Stat_t
		if err := unix.Lstat(at, &st); err != nil {
			return Unplaced.Because(at, err)
		}
		want = append(want, of(st))
	}
	var st unix.Stat_t
	if err := unix.Stat(home, &st); err != nil {
		return Unplaced.Because(home, err)
	}
	want = append(want, of(st))
	others, err := neighbours(folder)
	if err != nil {
		return Unplaced.Because(p.State, err)
	}
	at, err := unix.Dup(folder)
	if err != nil {
		return Unplaced.Because(p.State, err)
	}
	defer func() { _ = unix.Close(at) }()
	was := of(self)
	for depth := 0; ; depth++ {
		up, err := unix.Openat(at, "..", unix.O_RDONLY|unix.O_DIRECTORY|unix.O_CLOEXEC, 0)
		if err != nil {
			return Unplaced.Because(p.State, err)
		}
		_ = unix.Close(at)
		at = up
		var parent unix.Stat_t
		if err := unix.Fstat(at, &parent); err != nil {
			return Unplaced.Because(p.State, err)
		}
		is := of(parent)
		if is == was {
			return nil
		}
		if depth < len(want) && is != want[depth] {
			return Foreign.Of(p.State + ": not where the home puts it")
		}
		if others[is] {
			return Foreign.Of(p.State + ": inside the state of another program")
		}
		was = is
	}
}

// value: every folder beside the program's own in the root of state, the released Spwn's among them, by what each is
// and by what it leads to when it is a link.
func neighbours(folder int) (map[identity]bool, error) {
	root, err := unix.Openat(folder, "..", unix.O_RDONLY|unix.O_DIRECTORY|unix.O_CLOEXEC, 0)
	if err != nil {
		return nil, err
	}
	listing := os.NewFile(uintptr(root), "..")
	defer listing.Close()
	names, err := listing.Readdirnames(-1)
	if err != nil {
		return nil, err
	}
	others := map[identity]bool{}
	for _, name := range names {
		if name == configuration.Leaf {
			continue
		}
		for _, flags := range []int{unix.AT_SYMLINK_NOFOLLOW, 0} {
			var st unix.Stat_t
			if unix.Fstatat(root, name, &st, flags) == nil && st.Mode&unix.S_IFMT == unix.S_IFDIR {
				others[of(st)] = true
			}
		}
	}
	return others, nil
}

// invariant: the lock is opened in the trusted folder through its descriptor, with no link followed, and its own
// descriptor says the rest: a regular file, its owner's, with one name, so never a hard link to another's lock.
func (p Process) locked(folder int) (*os.File, *failure.Error) {
	fd, err := unix.Openat(folder, configuration.Lock, unix.O_RDWR|unix.O_CREAT|unix.O_NOFOLLOW|unix.O_CLOEXEC, 0o600)
	if errors.Is(err, unix.ELOOP) {
		return nil, Foreign.Of(p.State + ": " + configuration.Lock + " is a link")
	}
	if err != nil {
		return nil, Unplaced.Because(p.State, err)
	}
	var st unix.Stat_t
	if err := unix.Fstat(fd, &st); err != nil {
		_ = unix.Close(fd)
		return nil, Unplaced.Because(p.State, err)
	}
	if st.Mode&unix.S_IFMT != unix.S_IFREG || st.Uid != uint32(os.Getuid()) || st.Nlink != 1 {
		_ = unix.Close(fd)
		return nil, Foreign.Of(p.State + ": " + configuration.Lock + " is not a lock of its own")
	}
	return os.NewFile(uintptr(fd), filepath.Join(p.State, configuration.Lock)), nil
}

// invariant: nil once nothing is left at the socket's place, asked under the lock: a socket that answers is
// another's; on no answer, what is there is read through the trusted folder with no link followed, a socket removed
// through it, and anything else refused and left as it is.
func (p Process) stale(folder int) *failure.Error {
	if conn, err := net.DialTimeout("unix", p.socket(), time.Second); err == nil {
		_ = conn.Close()
		return Held.Of(p.socket())
	}
	var st unix.Stat_t
	err := unix.Fstatat(folder, configuration.Socket, &st, unix.AT_SYMLINK_NOFOLLOW)
	if errors.Is(err, unix.ENOENT) {
		return nil
	}
	if err != nil {
		return Unplaced.Because(p.socket(), err)
	}
	if st.Mode&unix.S_IFMT != unix.S_IFSOCK {
		return Unplaced.Of(p.socket() + ": not a socket")
	}
	if err := unix.Unlinkat(folder, configuration.Socket, 0); err != nil && !errors.Is(err, unix.ENOENT) {
		return Unplaced.Because(p.socket(), err)
	}
	return nil
}

// value: the agent's socket, by its bare name in the folder the engine works in, beside the engine's own.
const agentSocket = "agent.sock"

// invariant: the agent's socket is bound on its bare name in the folder the engine moved into by its descriptor, made
// 0600 in that folder closed to others, while the engine holds its lock, and a socket left at that name by an engine
// killed before is its own and is removed first. Beside that mode, a connection is answered only when the kernel says
// its peer runs as the engine's own user: a peer of another user, one whose user cannot be read, or any peer when no
// reader of a peer is handed, is closed unanswered. Each connection is served on its own and ends when the engine
// does; the socket is removed when the engine ends.
func (p Process) agent(ctx context.Context, folder int) (func(), error) {
	if p.Agent == nil {
		return func() {}, nil
	}
	var st unix.Stat_t
	if unix.Fstatat(folder, agentSocket, &st, unix.AT_SYMLINK_NOFOLLOW) == nil && st.Mode&unix.S_IFMT == unix.S_IFSOCK {
		_ = unix.Unlinkat(folder, agentSocket, 0)
	}
	before := unix.Umask(0o177)
	listener, err := net.Listen("unix", agentSocket)
	unix.Umask(before)
	if err != nil {
		return nil, err
	}
	listener.(*net.UnixListener).SetUnlinkOnClose(false)
	var served sync.WaitGroup
	served.Add(1)
	go func() {
		defer served.Done()
		var each sync.WaitGroup
		defer each.Wait()
		for {
			conn, err := listener.Accept()
			if err != nil {
				return
			}
			if !p.owned(conn) {
				_ = conn.Close()
				continue
			}
			each.Add(1)
			go func() {
				defer each.Done()
				stop := context.AfterFunc(ctx, func() { _ = conn.Close() })
				defer stop()
				defer conn.Close()
				_ = p.Agent(ctx, conn)
			}()
		}
	}()
	stop := context.AfterFunc(ctx, func() { _ = listener.Close() })
	return func() {
		stop()
		_ = listener.Close()
		served.Wait()
		_ = unix.Unlinkat(folder, agentSocket, 0)
	}, nil
}

// value: whether the kernel says the peer of a connection runs as the user the engine runs as.
func (p Process) owned(conn net.Conn) bool {
	unixConn, ok := conn.(*net.UnixConn)
	if !ok || p.Peer == nil {
		return false
	}
	raw, err := unixConn.SyscallConn()
	if err != nil {
		return false
	}
	uid, err := p.Peer(raw)
	return err == nil && uid == os.Getuid()
}

// invariant: the pid is written in the lock once the socket is bound and kept, so a refused engine leaves none; a pid
// that cannot be written unbinds the socket.
func (p Process) opened(folder int, lock *os.File) (net.Listener, identity, *failure.Error) {
	listener, made, refused := p.bound(folder)
	if refused != nil {
		return nil, identity{}, refused
	}
	if err := lock.Truncate(0); err != nil {
		p.unbound(folder, listener, made)
		return nil, identity{}, Unplaced.Because(p.State, err)
	}
	if _, err := lock.WriteAt([]byte(strconv.Itoa(os.Getpid())+"\n"), 0); err != nil {
		p.unbound(folder, listener, made)
		return nil, identity{}, Unplaced.Because(p.State, err)
	}
	return listener, made, nil
}

// invariant: the socket is bound on its bare name in the folder the engine works in, the trusted folder it moved into
// by its descriptor, so no path is resolved at the bind. The socket read through the descriptor is the one bound, and
// its path still leads to it, or the engine is refused and removes what it bound through the descriptor alone.
func (p Process) bound(folder int) (net.Listener, identity, *failure.Error) {
	before := unix.Umask(0o177)
	listener, err := net.Listen("unix", configuration.Socket)
	unix.Umask(before)
	if err != nil {
		return nil, identity{}, Unplaced.Because(p.socket(), err)
	}
	listener.(*net.UnixListener).SetUnlinkOnClose(false)
	made, refused := p.kept(folder, listener)
	if refused != nil {
		return nil, identity{}, refused
	}
	return listener, made, nil
}

func (p Process) kept(folder int, listener io.Closer) (identity, *failure.Error) {
	var made unix.Stat_t
	if err := unix.Fstatat(folder, configuration.Socket, &made, unix.AT_SYMLINK_NOFOLLOW); err != nil || made.Mode&unix.S_IFMT != unix.S_IFSOCK {
		_ = listener.Close()
		return identity{}, Foreign.Of(p.State + ": the socket was bound elsewhere")
	}
	var there unix.Stat_t
	if err := unix.Lstat(p.socket(), &there); err != nil || of(there) != of(made) {
		p.unbound(folder, listener, of(made))
		return identity{}, Foreign.Of(p.State + ": the socket was bound elsewhere")
	}
	return of(made), nil
}

func (p Process) unbound(folder int, listener io.Closer, made identity) {
	_ = listener.Close()
	var st unix.Stat_t
	if unix.Fstatat(folder, configuration.Socket, &st, unix.AT_SYMLINK_NOFOLLOW) == nil && of(st) == made {
		_ = unix.Unlinkat(folder, configuration.Socket, 0)
	}
}

// invariant: beside the socket's mode, a connection is answered only when the kernel says its peer runs as the
// engine's own user, as the agent's are: a peer of another user, one whose user cannot be read, or any peer when no
// reader of a peer is handed, is closed unanswered, and the log says so in one line.
// invariant: one call runs at a time, a watch excepted, which answers beside the others until it ends. Every
// connection taken is counted until it has answered, so an end asked by a call waits for each call taken before it
// to answer whole: once the call that asked has answered, `asked` is closed, and the engine takes no other.
func (p Process) serve(ctx, watching context.Context, listener net.Listener, log io.Writer, taken *sync.WaitGroup, asked chan struct{}) {
	var one sync.Mutex
	var once sync.Once
	handlers := p.guarded(&one, watching, log)
	go func() {
		<-ctx.Done()
		_ = listener.Close()
	}()
	for {
		conn, err := listener.Accept()
		if err != nil {
			return
		}
		if !p.owned(conn) {
			_ = conn.Close()
			write(log, "engine", "a connection of a user other than the engine's, or of no user the kernel says, was closed unanswered")
			continue
		}
		taken.Add(1)
		go func() {
			defer taken.Done()
			defer conn.Close()
			stopped := context.AfterFunc(ctx, func() { _ = conn.Close() })
			defer stopped()
			_ = command.Serve(ctx, conn, handlers)
			if p.Life.asked() {
				once.Do(func() { close(asked) })
			}
		}()
	}
}

// invariant: a watch and a follow answer in a context that ends when an end is asked, so they never hold the engine
// open; every other call runs alone, to its end. A call that fails is a line of the log, said under the noun of its call, by its
// code alone, never its input.
func (p Process) guarded(one *sync.Mutex, watching context.Context, log io.Writer) []call.Handler {
	guarded := make([]call.Handler, len(p.Calls))
	for i, handler := range p.Calls {
		acting := handler
		if handler.Meta().Confirms && p.Ended != nil {
			acting = timed{Handler: handler, ended: p.Ended, now: p.Clock}
			if p.Clock == nil {
				acting = timed{Handler: handler, ended: p.Ended, now: time.Now}
			}
		}
		guarded[i] = logging{Handler: alone{Handler: acting, one: one}, log: log}
		if meta := handler.Meta(); meta.Watch || meta.Follows {
			guarded[i] = logging{Handler: watched{Handler: handler, watching: watching}, log: log}
		}
		if handler.Meta().Confirms && p.Keep != nil {
			guarded[i] = journaled{Handler: guarded[i], keep: p.Keep}
		}
	}
	return guarded
}

// invariant: an act is a call that asks for the word before it runs. Each one that ended keeps one line of the
// journal, by its declared name and what it ended on; the answer is the act's, whether the line was kept or not.
type journaled struct {
	call.Handler
	keep func(ctx context.Context, name string, err error) error
}

func (j journaled) Invoke(ctx context.Context, in json.RawMessage, each func(any)) (any, error) {
	out, err := j.Handler.Invoke(ctx, in, each)
	_ = j.keep(context.WithoutCancel(ctx), j.Meta().Name, err)
	return out, err
}

// invariant: an act is timed from the moment it runs alone to its end, never while it waits for the call before it,
// and what it ended on is handed by its declared name, whatever it answered.
type timed struct {
	call.Handler
	ended func(name string, took time.Duration, err error)
	now   func() time.Time
}

func (t timed) Invoke(ctx context.Context, in json.RawMessage, each func(any)) (any, error) {
	began := t.now()
	out, err := t.Handler.Invoke(ctx, in, each)
	t.ended(t.Meta().Name, t.now().Sub(began), err)
	return out, err
}

type alone struct {
	call.Handler
	one *sync.Mutex
}

func (a alone) Invoke(ctx context.Context, in json.RawMessage, each func(any)) (any, error) {
	a.one.Lock()
	defer a.one.Unlock()
	return a.Handler.Invoke(ctx, in, each)
}

type watched struct {
	call.Handler
	watching context.Context
}

func (w watched) Invoke(ctx context.Context, in json.RawMessage, each func(any)) (any, error) {
	ctx, stop := context.WithCancel(ctx)
	defer stop()
	ended := context.AfterFunc(w.watching, stop)
	defer ended()
	return w.Handler.Invoke(ctx, in, each)
}

type logging struct {
	call.Handler
	log io.Writer
}

func (l logging) Invoke(ctx context.Context, in json.RawMessage, each func(any)) (any, error) {
	out, err := l.Handler.Invoke(ctx, in, each)
	if err != nil {
		meta := l.Handler.Meta()
		write(l.log, meta.Brick(), meta.Name+" refused: "+string(failure.From(err).Mode.Code))
	}
	return out, err
}

// value: the process the program runs in, as the calls of its own life ask it, for the engine held open and for the
// command line alike: the folder of the program's state it reads, whether it holds the engine, and the end a call
// asked, nothing, a quit or a restart.
type Life struct {
	State   string
	holding atomic.Bool
	ending  atomic.Int32
	trial   atomic.Pointer[core.Trial]
}

const (
	quitting   int32 = 1
	restarting int32 = 2
)

func (l *Life) End(again bool) {
	if l == nil || !l.holding.Load() {
		return
	}
	l.ending.CompareAndSwap(0, map[bool]int32{false: quitting, true: restarting}[again])
}

func (l *Life) Try(trial core.Trial) {
	if l == nil || !l.holding.Load() {
		return
	}
	if l.ending.CompareAndSwap(0, restarting) {
		l.trial.Store(&trial)
	}
}

// value: the new build the engine was asked to open on trial as it ended, if one was.
func (l *Life) Trial() (core.Trial, bool) {
	if l == nil {
		return core.Trial{}, false
	}
	trial := l.trial.Load()
	if trial == nil {
		return core.Trial{}, false
	}
	return *trial, true
}

func (l *Life) Held() bool { return l != nil && l.holding.Load() }

func (l *Life) hold() {
	if l != nil {
		l.holding.Store(true)
	}
}

func (l *Life) asked() bool { return l != nil && l.ending.Load() != 0 }

func (l *Life) again() bool { return l != nil && l.ending.Load() == restarting }

func (l *Life) process() Process { return Process{State: l.State} }

// invariant: an engine answers when something takes a connection on the socket at its place.
func (l *Life) Answers() bool {
	if l == nil || l.State == "" {
		return false
	}
	conn, err := net.DialTimeout("unix", filepath.Join(l.State, configuration.Socket), time.Second)
	if err != nil {
		return false
	}
	_ = conn.Close()
	return true
}

// invariant: the program a folder of the search holds under the name is the first regular file there that someone
// may run, in the order of the folders, a folder that is no absolute path skipped as the system skips it; it is
// this program's own when it is the file this process runs, links followed. Nothing is run or written to read it.
func (l *Life) First(name string, search []string) (string, bool) {
	var own os.FileInfo
	if self, err := os.Executable(); err == nil {
		own, _ = os.Stat(self)
	}
	for _, folder := range search {
		if !filepath.IsAbs(folder) {
			continue
		}
		candidate := filepath.Join(folder, name)
		info, err := os.Stat(candidate)
		if err != nil || !info.Mode().IsRegular() || info.Mode().Perm()&0o111 == 0 {
			continue
		}
		return candidate, own != nil && os.SameFile(info, own)
	}
	return "", false
}

// invariant: the program is installed when the file this process runs, links followed, is the program at `inside`
// in a folder whose name ends in `.app`: what is answered is the folder that holds that app, by its path, and the
// app's name there. A program run from anywhere else is installed nowhere, and nothing is read to say it but the
// file it runs.
func Installed(inside string) (at, app string, found bool) {
	running, err := os.Executable()
	if err != nil {
		return "", "", false
	}
	resolved, err := filepath.EvalSymlinks(running)
	if err != nil {
		return "", "", false
	}
	bundle, cut := strings.CutSuffix(resolved, string(filepath.Separator)+inside)
	if !cut || !strings.HasSuffix(bundle, ".app") {
		return "", "", false
	}
	return filepath.Dir(bundle), filepath.Base(bundle), true
}

// value: the log the engine writes in the folder of the program's state, read as `logs` reads it, and how often a
// follow looks for the lines written since.
type Log struct {
	State string
	Every time.Duration
}

func (g Log) File() string {
	if g.State == "" {
		return ""
	}
	return filepath.Join(g.State, logFolder, logFile)
}

// invariant: the log is read as it is written, through a descriptor of the trusted folder and with no link
// followed, the older file first; a folder not made yet holds no line, and nothing is written to read it. A follow
// reads the file again at each tick from where it stopped, a whole line at a time; a file that is no longer the one
// it read, or that is shorter, is read from its start.
func (g Log) Read(ctx context.Context, follow bool, each func([]contract.Line)) error {
	var lines []contract.Line
	var at mark
	for _, name := range []string{logOlder, logFile} {
		read, now, err := g.from(name, mark{})
		if err != nil {
			return err
		}
		lines = append(lines, read...)
		at = now
	}
	each(lines)
	if !follow {
		return nil
	}
	every := g.Every
	if every == 0 {
		every = 200 * time.Millisecond
	}
	tick := time.NewTicker(every)
	defer tick.Stop()
	for {
		select {
		case <-ctx.Done():
			return nil
		case <-tick.C:
		}
		read, now, err := g.from(logFile, at)
		if err != nil {
			return err
		}
		at = now
		if len(read) > 0 {
			each(read)
		}
	}
}

// value: how far a file of the log was read: which file it was, and the bytes of whole lines read in it.
type mark struct {
	file   identity
	offset int64
}

func (g Log) from(name string, was mark) ([]contract.Line, mark, error) {
	folder, refused := Process{State: g.State}.held()
	if refused != nil {
		if errors.Is(refused.Cause, unix.ENOENT) {
			return nil, mark{}, nil
		}
		return nil, mark{}, refused
	}
	defer unix.Close(folder)
	logs, refused := within(folder, logFolder, g.State)
	if refused != nil {
		if errors.Is(refused.Cause, unix.ENOENT) {
			return nil, mark{}, nil
		}
		return nil, mark{}, refused
	}
	defer unix.Close(logs)
	fd, err := unix.Openat(logs, name, unix.O_RDONLY|unix.O_NOFOLLOW|unix.O_CLOEXEC, 0)
	if errors.Is(err, unix.ENOENT) {
		return nil, mark{}, nil
	}
	if err != nil || !own(fd, unix.S_IFREG) {
		if err == nil {
			_ = unix.Close(fd)
		}
		return nil, mark{}, Foreign.Of(filepath.Join(g.State, logFolder, name) + ": not a log of its own")
	}
	file := os.NewFile(uintptr(fd), name)
	defer file.Close()
	var st unix.Stat_t
	if err := unix.Fstat(fd, &st); err != nil {
		return nil, mark{}, Unplaced.Because(g.State, err)
	}
	now := mark{file: of(st), offset: was.offset}
	if now.file != was.file || st.Size < was.offset {
		now.offset = 0
	}
	if _, err := file.Seek(now.offset, io.SeekStart); err != nil {
		return nil, mark{}, Unplaced.Because(g.State, err)
	}
	raw, err := io.ReadAll(file)
	if err != nil {
		return nil, mark{}, Unplaced.Because(g.State, err)
	}
	whole := strings.LastIndexByte(string(raw), '\n') + 1
	now.offset += int64(whole)
	var lines []contract.Line
	for _, row := range strings.Split(string(raw[:whole]), "\n") {
		if at, rest, cut := strings.Cut(row, "\t"); cut {
			from, says, _ := strings.Cut(rest, "\t")
			lines = append(lines, contract.Line{At: at, From: from, Says: says})
		}
	}
	return lines, now, nil
}

// invariant: the folder of the program's state is held to all that the engine holds it to, and nothing is made: a
// folder not made yet is no failure.
func (l *Life) Foreign() string {
	folder, refused := l.process().held()
	if refused != nil {
		if errors.Is(refused.Cause, unix.ENOENT) {
			return ""
		}
		return refused.Subject
	}
	_ = unix.Close(folder)
	return ""
}

// invariant: a socket is left when one stands at the engine's place, read with no link followed, and nothing answers
// on it; it is never removed here.
func (l *Life) Stale() string {
	socket := filepath.Join(l.State, configuration.Socket)
	var st unix.Stat_t
	if unix.Lstat(socket, &st) != nil || st.Mode&unix.S_IFMT != unix.S_IFSOCK {
		return ""
	}
	if conn, err := net.DialTimeout("unix", socket, time.Second); err == nil {
		_ = conn.Close()
		return ""
	}
	return socket
}

// invariant: a folder inside the trusted one, opened through its descriptor with no link followed, must be its
// owner's alone at 0700.
func within(folder int, name, state string) (int, *failure.Error) {
	fd, err := unix.Openat(folder, name, unix.O_RDONLY|unix.O_DIRECTORY|unix.O_NOFOLLOW|unix.O_CLOEXEC, 0)
	if errors.Is(err, unix.ELOOP) || errors.Is(err, unix.ENOTDIR) {
		return -1, Foreign.Of(state + ": " + name + " is a link, or no folder")
	}
	if err != nil {
		return -1, Unplaced.Because(state, err)
	}
	if !own(fd, unix.S_IFDIR) {
		_ = unix.Close(fd)
		return -1, Foreign.Of(state + ": " + name + " is not yours alone with mode 0700")
	}
	return fd, nil
}

func own(fd int, kind uint32) bool {
	var st unix.Stat_t
	return unix.Fstat(fd, &st) == nil && ours(st, kind)
}

// value: whether a file is its owner's alone: a folder at 0700, or a regular file of one name that neither the group
// nor the others may read.
func ours(st unix.Stat_t, kind uint32) bool {
	mode := uint32(st.Mode)
	if mode&unix.S_IFMT != kind || st.Uid != uint32(os.Getuid()) {
		return false
	}
	if kind == unix.S_IFDIR {
		return mode&0o7777 == 0o700
	}
	return st.Nlink == 1 && mode&0o077 == 0
}

// invariant: a restart starts the engine again in the process that held it, by its own program, its own words and
// the environment it was handed whole, so the parent that holds its stdin never sees it end. It answers only when
// the program cannot be started again.
func Restart() error {
	program, err := os.Executable()
	if err != nil {
		return Unplaced.Because("the program", err)
	}
	return Unplaced.Because(program, syscall.Exec(program, os.Args, syscall.Environ()))
}

// invariant: a run that ended on a restart starts again in this process, by its own program: as the build on trial
// when one was asked, then again as the build put back when the trial failed. It answers the status the engine on
// trial ended with, or why it could not start again.
func (p Process) Again(ctx context.Context) (int, error) {
	trial, on := p.Life.Trial()
	if !on {
		return 0, Restart()
	}
	program, err := os.Executable()
	if err != nil {
		return 0, Unplaced.Because("the program", err)
	}
	exit, err := p.Try(ctx, trial, program, os.Args[1:], TrialWait)
	if err != nil && failure.From(err).Mode.Code == contract.RolledBack.Code {
		return 0, Restart()
	}
	return exit, err
}

// value: how long a new build on trial has to answer its first hello, and how long it has to end once told to.
const (
	TrialWait = 60 * time.Second
	trialEnd  = 5 * time.Second
)

// invariant: a new build on trial runs as the engine in a child of this process, which holds the same stdin, says on
// the same streams, and is handed every signal this process gets, so Spwn Next still holds one process whose end is
// the engine's. Its first hello is `engine.status` answered on the socket with the child's own pid. Once it answered,
// the trial is kept and this process lives as long as the child, ending with its status. A child that ends, or gives
// no hello within wait, is told to end, then killed, and the trial put back: the answer is `engine.rolled-back`, for
// the face to start the build put back in this process; a trial that could not be put back is its failure. Each
// outcome is a line of the engine's log.
func (p Process) Try(ctx context.Context, trial core.Trial, program string, args []string, wait time.Duration) (int, error) {
	held, _ := p.Held.(*os.File)
	child, err := os.StartProcess(program, append([]string{program}, args...), &os.ProcAttr{Files: []*os.File{held, os.Stdout, os.Stderr}})
	if err != nil {
		return 0, p.back(ctx, trial, "it could not start: "+err.Error())
	}
	exited := make(chan int, 1)
	go func() {
		ended, err := child.Wait()
		if err != nil {
			exited <- -1
			return
		}
		exited <- ended.ExitCode()
	}()
	signals := make(chan os.Signal, 1)
	signal.Notify(signals, syscall.SIGTERM, syscall.SIGINT)
	defer signal.Stop(signals)
	go func() {
		for s := range signals {
			_ = child.Signal(s)
		}
	}()
	deadline := time.NewTimer(wait)
	defer deadline.Stop()
	tick := time.NewTicker(100 * time.Millisecond)
	defer tick.Stop()
	for !p.greeted(ctx, child.Pid) {
		select {
		case exit := <-exited:
			return 0, p.back(ctx, trial, "it ended with "+strconv.Itoa(exit)+" before its first hello")
		case <-deadline.C:
			_ = child.Signal(syscall.SIGTERM)
			select {
			case <-exited:
			case <-time.After(trialEnd):
				_ = child.Kill()
				<-exited
			}
			return 0, p.back(ctx, trial, "it gave no hello in "+wait.String())
		case <-tick.C:
		}
	}
	if err := trial.Kept(ctx); err != nil {
		p.note("engine", "version "+trial.Version+" answered, and the version before could not be kept as the way back: "+err.Error())
	} else {
		p.note("engine", "version "+trial.Version+" answered its first hello, and the version before is kept as the way back")
	}
	return <-exited, nil
}

func (p Process) back(ctx context.Context, trial core.Trial, why string) error {
	if err := trial.Back(ctx); err != nil {
		p.note("engine", "version "+trial.Version+" failed its trial, "+why+", and the version before could not be put back: "+err.Error())
		return err
	}
	p.note("engine", "version "+trial.Version+" failed its trial, "+why+", and the version before is back")
	return contract.RolledBack.Of(trial.Version + ": " + why)
}

// invariant: the hello is one call of `engine.status` on the socket, under its declaration, answered with the pid
// said; anything else, a refusal or no answer within a second, is no hello.
func (p Process) greeted(ctx context.Context, pid int) bool {
	var meta call.Meta
	for _, handler := range p.Calls {
		if handler.Meta().Name == contract.StatusOf.Name {
			meta = handler.Meta()
		}
	}
	if meta.Name == "" {
		return false
	}
	ctx, cut := context.WithTimeout(ctx, time.Second)
	defer cut()
	answered, err := command.Remote(meta, func() (io.ReadWriteCloser, error) {
		return net.DialTimeout("unix", p.socket(), time.Second)
	}).Invoke(ctx, json.RawMessage(`{}`), nil)
	status, ok := answered.(contract.Status)
	return err == nil && ok && status.PID == pid
}

// invariant: a line of the engine's log written with no engine open, through the trusted folder as the engine writes
// it; a folder or a log that refuses it keeps nothing, and refuses nothing.
func (p Process) note(from, says string) {
	folder, refused := p.held()
	if refused != nil {
		return
	}
	defer unix.Close(folder)
	log, refused := p.logged(folder)
	if refused != nil {
		return
	}
	defer log.Close()
	write(log, from, says)
}
