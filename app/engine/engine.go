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
		Repair: "set SPWN_ENGINE_SOCKET to a socket in a folder named spwn-next, reached through no link and apart from the state of any other program, or unset it, then open Spwn again",
	}
	Unplaced = failure.Mode{
		Code:   "engine.unplaced",
		Type:   failure.Failed,
		When:   "the engine has no place to answer on",
		Repair: "set HOME or XDG_STATE_HOME to an absolute path, or SPWN_ENGINE_SOCKET to the socket, then open Spwn again",
	}
)

// value: the engine as the program runs it while it is open: the calls it answers, the socket it answers them on,
// the folder of the program's state, empty when the system gives none, and the stream whose end closes it.
type Process struct {
	Calls  []call.Handler
	Socket string
	State  string
	Held   io.Reader
}

// invariant: the engine lives as long as the stream it is handed stays open, which is the stdin Spwn Next holds:
// whatever way the parent ends, the pipe closes and the engine ends with it; SIGTERM ends it the same way. Its
// socket lies in a folder of spwn-next's own or it is refused before any effect, so the released Spwn's state is
// never its own: `apart` says what own is. It takes the lock beside its socket before it binds, never through a
// link, and a second engine is refused that lock with the pid that holds it. A socket that still answers at its
// place is another's and refuses it too, and so does anything there that is no socket: it removes only a socket that
// answers nobody. It writes its pid in the lock once nothing refused it, binds the socket 0600 in a folder 0700,
// answers one connection per call, and removes its socket when it ends. What refused it is returned, for its face to
// tell.
func (p Process) Run(ctx context.Context) error {
	if p.Socket == "" {
		return Unplaced.Of("")
	}
	folder := filepath.Dir(p.Socket)
	if filepath.Base(folder) != configuration.Leaf {
		return Foreign.Of(p.Socket)
	}
	if refused := p.apart(folder); refused != nil {
		return refused
	}
	if err := os.MkdirAll(folder, 0o700); err != nil {
		return Unplaced.Because(folder, err)
	}
	place := filepath.Join(folder, configuration.Lock)
	lock, err := os.OpenFile(place, os.O_RDWR|os.O_CREATE|syscall.O_NOFOLLOW, 0o600)
	if errors.Is(err, syscall.ELOOP) {
		return Foreign.Of(p.Socket + ": " + place + " is a link")
	}
	if err != nil {
		return Unplaced.Because(folder, err)
	}
	defer lock.Close()
	if err := syscall.Flock(int(lock.Fd()), syscall.LOCK_EX|syscall.LOCK_NB); err != nil {
		holder, _ := io.ReadAll(lock)
		return Held.Of(p.Socket + ": pid " + strings.TrimSpace(string(holder)))
	}
	defer syscall.Flock(int(lock.Fd()), syscall.LOCK_UN)
	if refused := p.stale(); refused != nil {
		return refused
	}
	if err := lock.Truncate(0); err != nil {
		return Unplaced.Because(folder, err)
	}
	if _, err := lock.WriteAt([]byte(strconv.Itoa(os.Getpid())+"\n"), 0); err != nil {
		return Unplaced.Because(folder, err)
	}
	before := syscall.Umask(0o177)
	listener, err := net.Listen("unix", p.Socket)
	syscall.Umask(before)
	if err != nil {
		return Unplaced.Because(p.Socket, err)
	}
	defer listener.Close()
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

// invariant: the folder of the socket is spwn-next's own by what it is, never by its name alone: neither it nor a
// folder above it inside the root of state is a link, and once every link on its path is followed it lies in the
// folder of the program's state or outside that root. A folder of another program's state is refused whatever its
// name, the released Spwn's first.
func (p Process) apart(folder string) *failure.Error {
	root := ""
	if p.State != "" {
		root = filepath.Dir(p.State)
	}
	for at := folder; ; at = filepath.Dir(at) {
		info, err := os.Lstat(at)
		if err == nil && info.Mode()&os.ModeSymlink != 0 {
			return Foreign.Of(p.Socket + ": " + at + " is a link")
		}
		if err != nil && !errors.Is(err, os.ErrNotExist) {
			return Unplaced.Because(at, err)
		}
		if root == "" || !inside(filepath.Dir(at), root) {
			break
		}
	}
	if root == "" {
		return nil
	}
	resolved, err := resolve(folder)
	if err != nil {
		return Unplaced.Because(folder, err)
	}
	state, err := resolve(root)
	if err != nil {
		return Unplaced.Because(root, err)
	}
	if inside(resolved, state) && resolved != filepath.Join(state, configuration.Leaf) {
		return Foreign.Of(p.Socket + ": in the state of another program")
	}
	return nil
}

// value: the path with every link on it followed, the part that does not exist yet kept as it is written.
func resolve(place string) (string, error) {
	at, err := filepath.EvalSymlinks(place)
	if errors.Is(err, os.ErrNotExist) && filepath.Dir(place) != place {
		parent, err := resolve(filepath.Dir(place))
		return filepath.Join(parent, filepath.Base(place)), err
	}
	return at, err
}

// value: whether the place lies strictly under the folder.
func inside(place, folder string) bool {
	relative, err := filepath.Rel(folder, place)
	return err == nil && relative != "." && relative != ".." && !strings.HasPrefix(relative, "../")
}

// invariant: nil once nothing is left at the socket's place: a socket that answers nobody is removed; a socket that
// answers, or anything that is not a socket, is refused and left as it is.
func (p Process) stale() *failure.Error {
	info, err := os.Lstat(p.Socket)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return Unplaced.Because(p.Socket, err)
	}
	if info.Mode().Type() != os.ModeSocket {
		return Unplaced.Of(p.Socket + ": not a socket")
	}
	if conn, err := net.DialTimeout("unix", p.Socket, time.Second); err == nil {
		_ = conn.Close()
		return Held.Of(p.Socket)
	}
	if err := os.Remove(p.Socket); err != nil && !errors.Is(err, os.ErrNotExist) {
		return Unplaced.Because(p.Socket, err)
	}
	return nil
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
	}
	return guarded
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
