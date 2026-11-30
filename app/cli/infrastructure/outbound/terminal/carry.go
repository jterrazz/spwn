package terminal

import (
	"context"
	"io"
	"net"
	"os"
	"time"
)

// value: how long the dial of a machine's port 22 may take.
const carried = 10 * time.Second

// invariant: a session is carried between this process's standard streams and the machine's port 22 at the address
// handed, as bytes, both ways, until either side ends; it reads nothing of them.
func Carry(ctx context.Context, address string) error {
	conn, err := (&net.Dialer{Timeout: carried}).DialContext(ctx, "tcp", net.JoinHostPort(address, "22"))
	if err != nil {
		return err
	}
	defer conn.Close()
	done := make(chan struct{}, 1)
	go func() {
		_, _ = io.Copy(conn, os.Stdin)
		if tcp, ok := conn.(*net.TCPConn); ok {
			_ = tcp.CloseWrite()
		}
	}()
	go func() {
		_, _ = io.Copy(os.Stdout, conn)
		done <- struct{}{}
	}()
	select {
	case <-done:
	case <-ctx.Done():
	}
	return nil
}
