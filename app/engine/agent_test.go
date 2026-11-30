package engine

import (
	"context"
	"errors"
	"io"
	"os"
	"syscall"
	"testing"
)

// value: what a peer of the agent's socket reads back from one connection: the agent's one answered byte, or nothing
// when the connection is closed unanswered.
func answered(t *testing.T, peer func(raw syscall.RawConn) (int, error)) (string, int) {
	t.Helper()
	g := grounded(t)
	t.Chdir(g.p.State)
	served := 0
	g.p.Agent = func(_ context.Context, conn io.ReadWriter) error {
		served++
		_, err := conn.Write([]byte("y"))
		return err
	}
	g.p.Peer = peer
	ctx, cancel := context.WithCancel(context.Background())
	unagent, err := g.p.agent(ctx, g.folder)
	if err != nil {
		t.Fatal(err)
	}
	fd, err := syscall.Socket(syscall.AF_UNIX, syscall.SOCK_STREAM, 0)
	if err != nil {
		t.Fatal(err)
	}
	if err := syscall.Connect(fd, &syscall.SockaddrUnix{Name: agentSocket}); err != nil {
		t.Fatal(err)
	}
	conn := os.NewFile(uintptr(fd), agentSocket)
	read, _ := io.ReadAll(conn)
	_ = conn.Close()
	cancel()
	unagent()
	return string(read), served
}

func TestTheAgentAnswersAPeerOfTheEnginesOwnUser(t *testing.T) {
	read, served := answered(t, func(syscall.RawConn) (int, error) { return os.Getuid(), nil })
	if read != "y" || served != 1 {
		t.Fatalf("a peer of the engine's own user read %q, served %d times; want the agent's answer, once", read, served)
	}
}

func TestTheAgentClosesAPeerOfAnotherUserUnanswered(t *testing.T) {
	read, served := answered(t, func(syscall.RawConn) (int, error) { return os.Getuid() + 1, nil })
	if read != "" || served != 0 {
		t.Fatalf("a peer of another user read %q, served %d times; want the connection closed unanswered", read, served)
	}
}

func TestTheAgentClosesAPeerWhoseUserCannotBeReadUnanswered(t *testing.T) {
	read, served := answered(t, func(syscall.RawConn) (int, error) { return -1, errors.New("no credentials") })
	if read != "" || served != 0 {
		t.Fatalf("a peer of no readable user read %q, served %d times; want the connection closed unanswered", read, served)
	}
}

func TestTheAgentAnswersNoPeerWhenNoUserIsRead(t *testing.T) {
	read, served := answered(t, nil)
	if read != "" || served != 0 {
		t.Fatalf("with no reader of a peer, a peer read %q, served %d times; want the connection closed unanswered", read, served)
	}
}
