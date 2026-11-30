package door

import (
	"context"
	"errors"
	"fmt"
	"io"
	"time"

	"golang.org/x/crypto/ssh"

	devices "spwn.sh/core/engine/device/contract"
)

// value: the door of this Mac as ssh answers it: its device key, the book's answer to a key, and the link's own door,
// the challenge, the hello and each frame, each asked under the key ssh proved; and who is told what broke while it
// answered a connection, none for a door that says nothing.
type Door struct {
	Key       Key
	Recognize func(ctx context.Context, line string) (devices.Row, error)
	Challenge func(ctx context.Context, line string) ([]byte, error)
	Greet     func(ctx context.Context, line string, greeting []byte) ([]byte, error)
	Serve     func(ctx context.Context, line string, frame []byte) []byte
	Broke     func(err error)
	// value: what runs `cut` once `after` is spent, and the stop that disarms it; the system's timer when none, and a
	// proof's own, which no real clock waits on.
	after func(after time.Duration, cut func()) (stop func() bool)
}

func (d Door) late(cut func()) (stop func() bool) {
	if d.after != nil {
		return d.after(handshake, cut)
	}
	return time.AfterFunc(handshake, cut).Stop
}

const (
	// value: the protocol line the door answers with, naming no version a scanner could match.
	version = "SSH-2.0-spwn"
	// value: the keys a dialer may try on one connection.
	tries = 2
	// value: where the key ssh verified is kept on the connection, as the book reads a key.
	proved = "key"
)

var (
	errUnproved = errors.New("no key this Mac trusts was proved")
	errBroke    = errors.New("the door broke while it answered a connection")
)

// invariant: a key is judged each time the door is about to trust it: when it is offered, once its signature is
// verified, and once the handshake is over. Each judgement asks the book again and keeps nothing: what it answers is
// that key's own line or its refusal, so a dialer that asks about a key of the book it cannot sign for, then signs
// with another, is that other key or nobody. Who asks is read from the connection's own permissions, never from a
// word the dialer sent.
func (d Door) judge(ctx context.Context, key ssh.PublicKey) (*ssh.Permissions, error) {
	if key.Type() != ssh.KeyAlgoECDSA256 {
		return nil, errUnproved
	}
	line := lineOf(key)
	if _, err := d.Recognize(ctx, line); err != nil {
		return nil, err
	}
	return &ssh.Permissions{Extensions: map[string]string{proved: line}}, nil
}

func (d Door) terms(ctx context.Context) (*ssh.ServerConfig, error) {
	host, err := d.Key.signer(ctx, d.Broke)
	if err != nil {
		return nil, err
	}
	terms := &ssh.ServerConfig{
		Config:                  algorithms(),
		MaxAuthTries:            tries,
		ServerVersion:           version,
		PublicKeyAuthAlgorithms: signing(),
		PublicKeyCallback: func(_ ssh.ConnMetadata, key ssh.PublicKey) (*ssh.Permissions, error) {
			return d.judge(ctx, key)
		},
		VerifiedPublicKeyCallback: func(_ ssh.ConnMetadata, key ssh.PublicKey, _ *ssh.Permissions, _ string) (*ssh.Permissions, error) {
			return d.judge(ctx, key)
		},
	}
	terms.AddHostKey(host)
	return terms, nil
}

// invariant: one connection is answered: both keys are proved within the handshake's time or it is closed; then the
// one channel `link@spwn` is opened, every other channel is refused, every request answered no, and each ask on it is
// handed to the link under the key ssh proved. The connection ends with the context. A panic of what the door runs
// for one connection ends that connection alone and is told; the door answers the next.
func (d Door) Answer(ctx context.Context, stream io.ReadWriteCloser) (err error) {
	defer func() {
		if r := recover(); r != nil {
			_ = stream.Close()
			err = fmt.Errorf("%w: %v", errBroke, r)
			if d.Broke != nil {
				d.Broke(err)
			}
		}
	}()
	return d.answer(ctx, stream)
}

func (d Door) answer(ctx context.Context, stream io.ReadWriteCloser) error {
	conn := connOf(stream)
	defer func() { _ = conn.Close() }()
	stop := context.AfterFunc(ctx, func() { _ = conn.Close() })
	defer stop()
	terms, err := d.terms(ctx)
	if err != nil {
		return err
	}
	disarm := d.late(func() { _ = conn.Close() })
	server, channels, requests, err := ssh.NewServerConn(conn, terms)
	disarm()
	if err != nil {
		return err
	}
	defer func() { _ = server.Close() }()
	line := server.Permissions.Extensions[proved]
	if _, err := d.Recognize(ctx, line); err != nil {
		return err
	}
	go ssh.DiscardRequests(requests)
	for opened := range channels {
		if opened.ChannelType() != channelType {
			_ = opened.Reject(ssh.UnknownChannelType, "this door opens "+channelType+" alone")
			continue
		}
		ch, asked, err := opened.Accept()
		if err != nil {
			continue
		}
		go ssh.DiscardRequests(asked)
		go d.carry(ctx, line, ch)
	}
	return server.Wait()
}

// invariant: the asks of one channel are answered in the order they came, each under the key ssh proved; a message
// the door cannot read ends the channel, and so does a panic of what answers it, which is told.
func (d Door) carry(ctx context.Context, line string, ch ssh.Channel) {
	defer func() { _ = ch.Close() }()
	defer func() {
		if r := recover(); r != nil && d.Broke != nil {
			d.Broke(fmt.Errorf("%w: %v", errBroke, r))
		}
	}()
	for {
		op, body, err := read(ch)
		if err != nil {
			return
		}
		var answered reply
		switch op {
		case askChallenge:
			answered.Body, err = d.Challenge(ctx, line)
		case askGreet:
			answered.Body, err = d.Greet(ctx, line, body)
		case askSend:
			answered.Body = d.Serve(ctx, line, body)
		default:
			return
		}
		if err != nil {
			answered.Refused = err.Error()
		}
		if writeReply(ch, answered) != nil {
			return
		}
	}
}
