package door

import (
	"context"
	"errors"
	"net"
)

// invariant: the door listens on the one address it is given, never on every address of this Mac: an address that
// names no host, or the host of every address, is refused before anything listens.
func Listen(address string) (net.Listener, error) {
	host, _, err := net.SplitHostPort(address)
	if err != nil {
		return nil, err
	}
	if ip := net.ParseIP(host); host == "" || ip != nil && ip.IsUnspecified() {
		return nil, errors.New("the link listens on one address of this Mac, never on every one: " + address)
	}
	return net.Listen("tcp", address)
}

// invariant: the door answers every connection to its address, each on its own, until the context ends, which closes
// the listener.
func (d Door) Open(ctx context.Context, address string) error {
	listener, err := Listen(address)
	if err != nil {
		return err
	}
	stop := context.AfterFunc(ctx, func() { _ = listener.Close() })
	defer stop()
	for {
		conn, err := listener.Accept()
		if err != nil {
			if ctx.Err() != nil {
				return nil
			}
			return err
		}
		go func() { _ = d.Answer(ctx, conn) }()
	}
}

// value: a connection to a far Mac's door, at the address given, given up after the handshake's time.
func Reach(ctx context.Context, address string) (net.Conn, error) {
	dialer := net.Dialer{Timeout: handshake}
	return dialer.DialContext(ctx, "tcp", address)
}
