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
	"syscall"
	"time"

	"golang.org/x/sys/unix"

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
		When:   "the socket is not in a folder of spwn-next's own",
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
// state its socket lies in, empty when the home gives none, and the stream whose end closes it.
type Process struct {
	Calls []call.Handler
	State string
	Held  io.Reader
	// value: the opening of the memory in the folder the engine holds, by its descriptor; none opens nothing.
	Remember func(ctx context.Context, folder int) (closed func() error, err error)
	// value: what keeps a line of the journal for an act that ended, by the name of its call; none keeps nothing.
	Keep func(ctx context.Context, name string, err error) error
}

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
// when it ends. What refused it is returned, for its face to tell.
func (p Process) Run(ctx context.Context) error {
	if p.State == "" {
		return Unplaced.Of("")
	}
	if named := len(p.socket()); named >= socketBytes {
		return Unplaced.Of(p.socket() + ": " + strconv.Itoa(named) + " bytes, and a socket's path holds fewer")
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
	go p.serve(ctx, listener)
	<-ctx.Done()
	return nil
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
// home's `.local/state` and `.local` themselves, then the home; and none of its parents up to the root is a folder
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
	var own unix.Stat_t
	if err := unix.Fstat(folder, &own); err != nil {
		return Unplaced.Because(p.State, err)
	}
	if own.Mode&unix.S_IFMT != unix.S_IFDIR || own.Uid != uint32(os.Getuid()) || own.Mode&0o7777 != 0o700 {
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
	was := of(own)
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

// invariant: one call runs at a time, a watch excepted, which answers beside the others until it ends.
func (p Process) serve(ctx context.Context, listener net.Listener) {
	var one sync.Mutex
	watches := map[string]bool{}
	for _, handler := range p.Calls {
		watches[handler.Meta().Name] = handler.Meta().Watch
	}
	handlers := p.guarded(&one, watches)
	go func() {
		<-ctx.Done()
		_ = listener.Close()
	}()
	for {
		conn, err := listener.Accept()
		if err != nil {
			return
		}
		go func() {
			defer conn.Close()
			stopped := context.AfterFunc(ctx, func() { _ = conn.Close() })
			defer stopped()
			_ = command.Serve(ctx, conn, handlers)
		}()
	}
}

func (p Process) guarded(one *sync.Mutex, watches map[string]bool) []call.Handler {
	guarded := make([]call.Handler, len(p.Calls))
	for i, handler := range p.Calls {
		guarded[i] = handler
		if !watches[handler.Meta().Name] {
			guarded[i] = alone{Handler: handler, one: one}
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

type alone struct {
	call.Handler
	one *sync.Mutex
}

func (a alone) Invoke(ctx context.Context, in json.RawMessage, each func(any)) (any, error) {
	a.one.Lock()
	defer a.one.Unlock()
	return a.Handler.Invoke(ctx, in, each)
}
