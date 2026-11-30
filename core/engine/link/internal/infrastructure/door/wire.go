package door

import (
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"time"
)

// value: the name of the one channel the door opens, in the `@domain` form RFC 4250 section 4.6.1 gives a name of
// one's own.
const channelType = "link@spwn"

// value: what a dialer asks the door on the channel: a challenge for its next hello, that hello, or one frame.
const (
	askChallenge byte = 'c'
	askGreet     byte = 'g'
	askSend      byte = 's'
)

// value: the most bytes one message of the channel holds; a far Mac that says more is cut off.
const most = 16 << 20

// value: how long a connection may take to prove both keys before the door closes it.
const handshake = 10 * time.Second

// value: what the door answers one ask: the bytes the link answered, and the words of its refusal, either or both.
type reply struct {
	Body    []byte `json:"body,omitempty"`
	Refused string `json:"refused,omitempty"`
}

func write(w io.Writer, op byte, body []byte) error {
	if len(body) > most {
		return fmt.Errorf("a message of %d bytes is more than the %d the link carries", len(body), most)
	}
	head := make([]byte, 5)
	head[0] = op
	binary.BigEndian.PutUint32(head[1:], uint32(len(body)))
	if _, err := w.Write(append(head, body...)); err != nil {
		return err
	}
	return nil
}

func read(r io.Reader) (byte, []byte, error) {
	head := make([]byte, 5)
	if _, err := io.ReadFull(r, head); err != nil {
		return 0, nil, err
	}
	size := binary.BigEndian.Uint32(head[1:])
	if size > most {
		return 0, nil, fmt.Errorf("a message of %d bytes is more than the %d the link carries", size, most)
	}
	body := make([]byte, size)
	if _, err := io.ReadFull(r, body); err != nil {
		return 0, nil, err
	}
	return head[0], body, nil
}

func writeReply(w io.Writer, r reply) error {
	encoded, err := json.Marshal(r)
	if err != nil {
		return err
	}
	return write(w, 'r', encoded)
}

func readReply(r io.Reader) (reply, error) {
	op, body, err := read(r)
	if err != nil {
		return reply{}, err
	}
	if op != 'r' {
		return reply{}, errors.New("the door answered with something that is no reply")
	}
	var answered reply
	if err := json.Unmarshal(body, &answered); err != nil {
		return reply{}, err
	}
	return answered, nil
}

// value: a stream of bytes as ssh reads a connection: a connection of the network is one already, and any other
// stream is given addresses that name nothing and the deadlines it can keep.
func connOf(stream io.ReadWriteCloser) net.Conn {
	if conn, ok := stream.(net.Conn); ok {
		return conn
	}
	return streamed{stream}
}

type streamed struct{ io.ReadWriteCloser }

type nowhere struct{}

func (nowhere) Network() string { return "stream" }
func (nowhere) String() string  { return "stream" }

func (streamed) LocalAddr() net.Addr  { return nowhere{} }
func (streamed) RemoteAddr() net.Addr { return nowhere{} }

func (s streamed) SetDeadline(t time.Time) error {
	if d, ok := s.ReadWriteCloser.(interface{ SetDeadline(time.Time) error }); ok {
		return d.SetDeadline(t)
	}
	return nil
}

func (s streamed) SetReadDeadline(t time.Time) error {
	if d, ok := s.ReadWriteCloser.(interface{ SetReadDeadline(time.Time) error }); ok {
		return d.SetReadDeadline(t)
	}
	return nil
}

func (s streamed) SetWriteDeadline(t time.Time) error {
	if d, ok := s.ReadWriteCloser.(interface{ SetWriteDeadline(time.Time) error }); ok {
		return d.SetWriteDeadline(t)
	}
	return nil
}
