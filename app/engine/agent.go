package engine

import (
	"context"
	"net"
	"os"
	"sync"

	"golang.org/x/sys/unix"
)

// value: the agent's socket, by its bare name in the folder the engine works in, beside the engine's own.
const agentSocket = "agent.sock"

// invariant: the agent's socket is bound on its bare name in the folder the engine moved into by its descriptor, made
// 0600 in that folder closed to others, while the engine holds its lock, so a socket left at that name by an engine
// killed before is its own and is removed first. A connection of a peer of another user, or one whose user cannot be
// read, is closed unanswered. Each connection is served on its own and ends when the engine does; the socket is removed
// when the engine ends.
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
			if !owned(conn) {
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

// value: whether the peer of a connection runs as the user the engine runs as.
func owned(conn net.Conn) bool {
	unixConn, ok := conn.(*net.UnixConn)
	if !ok {
		return false
	}
	raw, err := unixConn.SyscallConn()
	if err != nil {
		return false
	}
	var uid int
	var read error
	if err := raw.Control(func(fd uintptr) { uid, read = peer(int(fd)) }); err != nil || read != nil {
		return false
	}
	return uid == os.Getuid()
}
