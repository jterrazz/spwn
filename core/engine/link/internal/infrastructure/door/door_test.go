package door

import (
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/sha256"
	"errors"
	"io"
	"testing"
	"time"

	"golang.org/x/crypto/ssh"

	devices "spwn.sh/core/engine/device/contract"
)

// invariant: the door opens the one channel `link@spwn` to a key it trusts and refuses every other type as ssh's
// unknown channel type, on a connection that goes on answering its link.
func TestTheDoorOpensTheLinkChannelAlone(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	t.Cleanup(cancel)
	mini, studio := deviceKey(t), deviceKey(t)
	opened := Door{
		Key: mini.key,
		Recognize: func(_ context.Context, line string) (devices.Row, error) {
			if line != studio.line {
				return devices.Row{}, errors.New("a key the book never paired")
			}
			return devices.Row{Name: "studio"}, nil
		},
		Serve: func(context.Context, string, []byte) []byte { return []byte("served") },
	}
	near, far := pipe()
	go func() { _ = opened.Answer(ctx, far) }()
	way, err := Dial(ctx, near, studio.key, mini.fingerprint)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = way.Close() })
	for _, kind := range []string{"session", "direct-tcpip", "forwarded-tcpip", "x11", "auth-agent@openssh.com", channelType + "2"} {
		_, _, err := way.conn.OpenChannel(kind, nil)
		var refused *ssh.OpenChannelError
		if !errors.As(err, &refused) || refused.Reason != ssh.UnknownChannelType {
			t.Errorf("the door opened %q: %v", kind, err)
		}
	}
	if body, err := way.Send(ctx, []byte("a frame")); err != nil || string(body) != "served" {
		t.Errorf("the link after the refusals: %q, %v", body, err)
	}
}

// invariant: a peer that connects and never speaks is cut once the handshake's ten seconds are spent: the door arms
// that limit before the handshake, and its connection ends when the limit is reached, with nothing proved.
func TestAPeerThatStallsIsCutAtTheHandshakeLimit(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	t.Cleanup(cancel)
	mini := deviceKey(t)
	armed := make(chan func(), 1)
	var limit time.Duration
	opened := Door{
		Key:       mini.key,
		Recognize: func(context.Context, string) (devices.Row, error) { return devices.Row{Name: "studio"}, nil },
		after: func(after time.Duration, cut func()) func() bool {
			limit = after
			armed <- cut
			return func() bool { return true }
		},
	}
	near, far := pipe()
	t.Cleanup(func() { _ = near.Close() })
	answered := make(chan error, 1)
	go func() { answered <- opened.Answer(ctx, far) }()
	cut := <-armed
	if limit != 10*time.Second {
		t.Errorf("the handshake's limit is %v", limit)
	}
	select {
	case err := <-answered:
		t.Fatalf("a silent peer was cut before its limit: %v", err)
	default:
	}
	cut()
	if err := <-answered; err == nil {
		t.Error("a peer that said nothing was answered as proved")
	}
}

// value: a device key of the proof, held in the memory of the process: the key the door signs with, its public line
// and its fingerprint.
type held struct {
	key         Key
	line        string
	fingerprint string
}

func deviceKey(t *testing.T) held {
	t.Helper()
	private, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	public, err := ssh.NewPublicKey(&private.PublicKey)
	if err != nil {
		t.Fatal(err)
	}
	line := lineOf(public)
	sign := func(_ context.Context, message []byte) (string, []byte, error) {
		sum := sha256.Sum256(message)
		der, err := ecdsa.SignASN1(rand.Reader, private, sum[:])
		return line, der, err
	}
	own := func(context.Context) (string, error) { return line, nil }
	return held{key: Key{Own: own, Sign: sign}, line: line, fingerprint: ssh.FingerprintSHA256(public)}
}

// value: one connection in this process, as two ends: each direction holds what was written until it is read, so
// both ends may speak first as two Macs on a network do.
func pipe() (near, far io.ReadWriteCloser) {
	toFar, fromNear := carried()
	toNear, fromFar := carried()
	return end{Reader: toNear, Writer: fromNear, closers: []io.Closer{toNear, fromNear}}, end{Reader: toFar, Writer: fromFar, closers: []io.Closer{toFar, fromFar}}
}

// value: one direction: what is written to the writer is read from the reader, in order, held in between.
func carried() (*io.PipeReader, *io.PipeWriter) {
	in, written := io.Pipe()
	read, out := io.Pipe()
	held := make(chan []byte, 1024)
	go func() {
		defer close(held)
		for {
			chunk := make([]byte, 32<<10)
			n, err := in.Read(chunk)
			if n > 0 {
				held <- chunk[:n]
			}
			if err != nil {
				return
			}
		}
	}()
	go func() {
		for chunk := range held {
			if _, err := out.Write(chunk); err != nil {
				_ = in.Close()
				break
			}
		}
		_ = out.Close()
	}()
	return read, written
}

type end struct {
	io.Reader
	io.Writer
	closers []io.Closer
}

func (e end) Close() error {
	for _, closer := range e.closers {
		_ = closer.Close()
	}
	return nil
}
