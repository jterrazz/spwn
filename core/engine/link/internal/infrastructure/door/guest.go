package door

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"net"
	"strings"
	"sync"
	"time"

	"golang.org/x/crypto/ssh"
)

// value: the one host key type a guest is pinned by: the ed25519 key its lockdown makes and prints.
func guestHostKeys() []string { return []string{ssh.KeyAlgoED25519} }

// value: a guest's own sshd, reached under the host key pinned for it, which runs one command at a time.
type Shell struct {
	client *ssh.Client
}

// value: what a command run in a guest printed on each stream, and the status it ended with.
type Ran struct {
	Output, Errors string
	Exit           int
}

// invariant: a guest is dialed only under the host key pinned for it: the key that answers must be an ed25519 key with
// the print pinned, or the dial is refused before this Mac's key signs anything; no print pinned dials nothing. The
// login is the device key of this Mac alone, as the user named: no agent, no password, nothing asked of a person.
func Guest(ctx context.Context, stream io.ReadWriteCloser, key Key, user, fingerprint string) (*Shell, error) {
	conn := connOf(stream)
	if err := Pinned(fingerprint); err != nil {
		_ = conn.Close()
		return nil, err
	}
	stop := context.AfterFunc(ctx, func() { _ = conn.Close() })
	defer stop()
	own, err := key.signer(ctx, nil)
	if err != nil {
		_ = conn.Close()
		return nil, err
	}
	terms := &ssh.ClientConfig{
		Config:            algorithms(),
		User:              user,
		Auth:              []ssh.AuthMethod{ssh.PublicKeys(own)},
		HostKeyAlgorithms: guestHostKeys(),
		HostKeyCallback: func(_ string, _ net.Addr, host ssh.PublicKey) error {
			if host.Type() != ssh.KeyAlgoED25519 || ssh.FingerprintSHA256(host) != fingerprint {
				return errors.New("the guest answered with another host key than the one pinned for it")
			}
			return nil
		},
	}
	late := time.AfterFunc(handshake, func() { _ = conn.Close() })
	client, channels, requests, err := ssh.NewClientConn(conn, "guest", terms)
	late.Stop()
	if err != nil {
		_ = conn.Close()
		return nil, err
	}
	return &Shell{client: ssh.NewClient(client, channels, requests)}, nil
}

// value: whether a print pins a guest's host key: one of the SHA-256 form ssh writes, and never none.
func Pinned(fingerprint string) error {
	if !strings.HasPrefix(fingerprint, "SHA256:") || len(fingerprint) != len("SHA256:")+43 {
		return errors.New("no host key is pinned for the guest, so it is never dialed")
	}
	return nil
}

// invariant: a command reaches the guest as its words, each quoted whole for the shell sshd hands it to, so no word is
// read as more than one, as an option of the shell, or as a second command; a word holding a NUL, which no quoting
// carries, and an empty command are refused before anything is sent. What it prints is kept up to `most` bytes on
// each stream, the rest dropped. A command cut by its context is sent a kill and its session closed, and the cut is
// answered at once with what it printed before, never after the command chooses to end.
func (s *Shell) Run(ctx context.Context, words []string, stdin []byte, most int) (Ran, error) {
	line, err := Quoted(words)
	if err != nil {
		return Ran{}, err
	}
	session, err := s.client.NewSession()
	if err != nil {
		return Ran{}, err
	}
	defer func() { _ = session.Close() }()
	output, errs := &bounded{most: most}, &bounded{most: most}
	session.Stdin, session.Stdout, session.Stderr = bytes.NewReader(stdin), output, errs
	if err := session.Start(line); err != nil {
		return Ran{}, err
	}
	ended := make(chan error, 1)
	go func() { ended <- session.Wait() }()
	select {
	case err = <-ended:
	case <-ctx.Done():
		_ = session.Signal(ssh.SIGKILL)
		_ = session.Close()
		return Ran{Output: output.String(), Errors: errs.String()}, ctx.Err()
	}
	ran := Ran{Output: output.String(), Errors: errs.String()}
	var exited *ssh.ExitError
	switch {
	case errors.As(err, &exited):
		ran.Exit = exited.ExitStatus()
		return ran, nil
	case err != nil:
		return ran, err
	}
	return ran, nil
}

func (s *Shell) Close() error {
	return s.client.Close()
}

// value: the words of a command as one line a POSIX shell reads back into the same words: each word in single
// quotes, a quote inside it closed, escaped and opened again.
func Quoted(words []string) (string, error) {
	if len(words) == 0 {
		return "", errors.New("an empty command runs nothing")
	}
	quoted := make([]string, len(words))
	for i, word := range words {
		if strings.ContainsRune(word, 0) {
			return "", fmt.Errorf("the word %d of the command holds a NUL, which no shell carries", i)
		}
		quoted[i] = "'" + strings.ReplaceAll(word, "'", `'\''`) + "'"
	}
	return strings.Join(quoted, " "), nil
}

// value: a stream kept up to its most bytes, the rest read and dropped, so a guest that prints without end fills no
// memory.
type bounded struct {
	mu   sync.Mutex
	most int
	kept bytes.Buffer
}

func (b *bounded) Write(p []byte) (int, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	if room := b.most - b.kept.Len(); room > 0 {
		b.kept.Write(p[:min(room, len(p))])
	}
	return len(p), nil
}

func (b *bounded) String() string {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.kept.String()
}
