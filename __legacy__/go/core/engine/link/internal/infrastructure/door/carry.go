package door

import (
	"context"
	"io"
	"net"
)

// invariant: a session is carried between in and out and a machine's port 22 at the address handed, as bytes, both
// ways, until either side ends; it reads nothing of them, so the host key is the owner's ssh's to hold to the pin.
func Carry(ctx context.Context, address string, in io.Reader, out io.Writer) error {
	conn, err := Reach(ctx, net.JoinHostPort(address, "22"))
	if err != nil {
		return err
	}
	defer conn.Close()
	done := make(chan struct{}, 1)
	go func() {
		_, _ = io.Copy(conn, in)
		if tcp, ok := conn.(*net.TCPConn); ok {
			_ = tcp.CloseWrite()
		}
	}()
	go func() {
		_, _ = io.Copy(out, conn)
		done <- struct{}{}
	}()
	select {
	case <-done:
	case <-ctx.Done():
	}
	return nil
}
