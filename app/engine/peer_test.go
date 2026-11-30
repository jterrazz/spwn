package engine

import (
	"bytes"
	"context"
	"errors"
	"io"
	"os"
	"strings"
	"sync"
	"syscall"
	"testing"

	"spwn.sh/core/engine/engine/contract"
	"spwn.sh/core/engine/system"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/configuration"
)

// value: a log the engine writes from its connections while a proof reads it.
type kept struct {
	mu  sync.Mutex
	buf bytes.Buffer
}

func (k *kept) Write(p []byte) (int, error) {
	k.mu.Lock()
	defer k.mu.Unlock()
	return k.buf.Write(p)
}

func (k *kept) String() string {
	k.mu.Lock()
	defer k.mu.Unlock()
	return k.buf.String()
}

// value: what one connection to the engine's socket reads back to the status asked on it, the peer of the connection
// read by peer, and what the engine's log said meanwhile.
func status(t *testing.T, peer func(raw syscall.RawConn) (int, error)) (string, string) {
	t.Helper()
	g := grounded(t)
	t.Chdir(g.p.State)
	open := call.Bind(contract.StatusOf, func(context.Context, contract.NoInput) (contract.Status, error) {
		return contract.Status{Open: true}, nil
	})
	g.p.Calls, g.p.Peer = []call.Handler{open}, peer
	listener, made, refused := g.p.bound(g.folder)
	if refused != nil {
		t.Fatal(refused)
	}
	defer g.p.unbound(g.folder, listener, made)
	var log kept
	var taken sync.WaitGroup
	ctx, cancel := context.WithCancel(context.Background())
	served := make(chan struct{})
	go func() {
		defer close(served)
		g.p.serve(ctx, ctx, listener, &log, &taken, make(chan struct{}))
	}()
	fd, err := syscall.Socket(syscall.AF_UNIX, syscall.SOCK_STREAM, 0)
	if err != nil {
		t.Fatal(err)
	}
	if err := syscall.Connect(fd, &syscall.SockaddrUnix{Name: configuration.Socket}); err != nil {
		t.Fatal(err)
	}
	conn := os.NewFile(uintptr(fd), configuration.Socket)
	_, _ = io.WriteString(conn, `{"call":"engine.status","input":{}}`+"\n")
	read, _ := io.ReadAll(conn)
	_ = conn.Close()
	cancel()
	<-served
	taken.Wait()
	return string(read), log.String()
}

// value: the line the engine's log says for a connection it closed unanswered.
const unanswered = "a connection of a user other than the engine's, or of no user the kernel says, was closed unanswered"

func TestTheEngineAnswersAPeerOfItsOwnUser(t *testing.T) {
	read, log := status(t, func(syscall.RawConn) (int, error) { return os.Getuid(), nil })
	if !strings.Contains(read, `"open":true`) || strings.Contains(log, unanswered) {
		t.Fatalf("a peer of the engine's own user read %q, and the log says %q; want the status, and no refusal", read, log)
	}
}

func TestTheEngineAnswersItsOwnUserAsTheKernelSaysIt(t *testing.T) {
	read, log := status(t, system.Peer)
	if !strings.Contains(read, `"open":true`) || strings.Contains(log, unanswered) {
		t.Fatalf("a peer of the engine's own user, read by the kernel, read %q, and the log says %q; want the status", read, log)
	}
}

func TestTheEngineClosesAPeerOfAnotherUserUnansweredAndSaysSo(t *testing.T) {
	read, log := status(t, func(syscall.RawConn) (int, error) { return os.Getuid() + 1, nil })
	if read != "" || !strings.Contains(log, "\tengine\t"+unanswered+"\n") {
		t.Fatalf("a peer of another user read %q, and the log says %q; want the connection closed unanswered, and said", read, log)
	}
}

func TestTheEngineClosesAPeerWhoseUserCannotBeReadUnanswered(t *testing.T) {
	read, log := status(t, func(syscall.RawConn) (int, error) { return -1, errors.New("no credentials") })
	if read != "" || !strings.Contains(log, unanswered) {
		t.Fatalf("a peer of no readable user read %q, and the log says %q; want the connection closed unanswered, and said", read, log)
	}
}

func TestTheEngineAnswersNoPeerWhenNoUserIsRead(t *testing.T) {
	read, log := status(t, nil)
	if read != "" || !strings.Contains(log, unanswered) {
		t.Fatalf("with no reader of a peer, a peer read %q, and the log says %q; want the connection closed unanswered, and said", read, log)
	}
}
