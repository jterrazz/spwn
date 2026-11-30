package door

import (
	"context"
	"errors"
	"io"
	"net"
	"sync"
	"time"

	"golang.org/x/crypto/ssh"
)

// value: the way to one far Mac's door, once both keys are proved: the line of the key that answered, and the one
// channel every ask of the link takes, one ask at a time.
type Way struct {
	Line string
	conn ssh.Conn
	ch   ssh.Channel
	mu   sync.Mutex
}

// invariant: a Mac is dialed only to the key this Mac paired: the key that answers must have the fingerprint the
// book holds for the device dialed, or the dial is refused before this Mac's key signs anything; the dialer proves
// its own device key, and opens the one channel `link@spwn`.
func Dial(ctx context.Context, stream io.ReadWriteCloser, key Key, fingerprint string) (*Way, error) {
	conn := connOf(stream)
	stop := context.AfterFunc(ctx, func() { _ = conn.Close() })
	defer stop()
	own, err := key.signer(ctx, nil)
	if err != nil {
		_ = conn.Close()
		return nil, err
	}
	var answered string
	terms := &ssh.ClientConfig{
		Config:            algorithms(),
		User:              "spwn",
		Auth:              []ssh.AuthMethod{ssh.PublicKeys(own)},
		HostKeyAlgorithms: signing(),
		HostKeyCallback: func(_ string, _ net.Addr, host ssh.PublicKey) error {
			if ssh.FingerprintSHA256(host) != fingerprint {
				return errors.New("the Mac that answered holds another key than the one this Mac paired")
			}
			answered = lineOf(host)
			return nil
		},
	}
	late := time.AfterFunc(handshake, func() { _ = conn.Close() })
	client, channels, requests, err := ssh.NewClientConn(conn, "spwn", terms)
	late.Stop()
	if err != nil {
		_ = conn.Close()
		return nil, err
	}
	go ssh.DiscardRequests(requests)
	go func() {
		for opened := range channels {
			_ = opened.Reject(ssh.Prohibited, "a dialer opens nothing")
		}
	}()
	ch, asked, err := client.OpenChannel(channelType, nil)
	if err != nil {
		_ = client.Close()
		return nil, err
	}
	go ssh.DiscardRequests(asked)
	return &Way{Line: answered, conn: client, ch: ch}, nil
}

func (w *Way) ask(ctx context.Context, op byte, body []byte) ([]byte, error) {
	w.mu.Lock()
	defer w.mu.Unlock()
	stop := context.AfterFunc(ctx, func() { _ = w.conn.Close() })
	defer stop()
	if err := write(w.ch, op, body); err != nil {
		return nil, err
	}
	answered, err := readReply(w.ch)
	switch {
	case err != nil:
		return nil, err
	case len(answered.Body) == 0 && answered.Refused != "":
		return nil, errors.New(answered.Refused)
	}
	return answered.Body, nil
}

func (w *Way) Challenge(ctx context.Context) ([]byte, error) {
	return w.ask(ctx, askChallenge, nil)
}

// invariant: the far door answers its own hello even when it refuses the link, and the way carries that hello alone:
// each side reaches the verdict by itself.
func (w *Way) Greet(ctx context.Context, greeting []byte) ([]byte, error) {
	return w.ask(ctx, askGreet, greeting)
}

func (w *Way) Send(ctx context.Context, frame []byte) ([]byte, error) {
	return w.ask(ctx, askSend, frame)
}

func (w *Way) Close() error {
	return w.conn.Close()
}
