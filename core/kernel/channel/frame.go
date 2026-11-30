package channel

import (
	"bytes"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"strconv"
)

// value: one call asked over a link: the challenge of the hello it follows, its count on that hello, the call by its
// name and its input, and nothing else. Who asks is the transport's to say, from the key it proved, so no word of a
// frame names a device, an owner or a place.
type Frame struct {
	Challenge []byte          `json:"challenge"`
	Count     uint64          `json:"count"`
	Call      string          `json:"call"`
	Input     json.RawMessage `json:"input"`
}

// value: what a door hands a dialer before its hello: bytes drawn for that one hello, which the dialer's device key
// signs with it.
type Challenge struct {
	Challenge []byte `json:"challenge"`
}

// value: the hello a dialer says, the public line of the key it says it with, and that key's signature of the
// challenge and the hello together.
type Greeting struct {
	Hello json.RawMessage `json:"hello"`
	Key   string          `json:"key"`
	Proof []byte          `json:"proof"`
}

// value: the size of a challenge, in bytes drawn from the system's randomness.
const ChallengeSize = 32

// invariant: what a dialer's key signs is the format of the link, both keys of the connection (the dialer's, then
// the door's, each as its type and its base64), the challenge and the hello, each behind its length and all behind a
// prefix of their own: a signature made for one hello is never one of anything else the key signs, nor one for
// another door, another dialer or another format, and no two of its parts can be read as one another.
func Proved(format int, dialer, door string, challenge, hello []byte) []byte {
	proved := []byte("spwn link hello\n")
	for _, part := range [][]byte{[]byte(strconv.Itoa(format)), []byte(dialer), []byte(door), challenge, hello} {
		proved = binary.BigEndian.AppendUint32(proved, uint32(len(part)))
		proved = append(proved, part...)
	}
	return proved
}

// value: what a call asked over a link answers: its document, or the code and the words of the failure that refused
// it, never both.
type Answer struct {
	Document json.RawMessage `json:"document,omitempty"`
	Failure  *Failure        `json:"failure,omitempty"`
}

type Failure struct {
	Code string `json:"code"`
	Says string `json:"says"`
}

// value: the one call of the link itself: it answers this build's description of one channel, so the side whose
// mark differs says where the two descriptions part.
const Describing = "link.describe"

// value: what `link.describe` reads: the channel whose description is asked.
type Describe struct {
	Channel string `json:"channel"`
}

// value: the frame as the bytes on the wire.
func (f Frame) Written() []byte {
	return onWire(f)
}

func (a Answer) Written() []byte {
	return onWire(a)
}

func onWire(document any) []byte {
	raw, err := json.Marshal(document)
	if err != nil {
		panic(fmt.Sprintf("channel: a frame cannot be written: %v", err))
	}
	return raw
}

// invariant: a frame is read strictly: a word this format does not hold refuses it, never dropped, so a frame that
// says more than a call and its input, as which device it comes from, is refused whole.
func ReadFrame(raw []byte) (Frame, error) {
	var f Frame
	if err := strict(raw, &f); err != nil {
		return Frame{}, fmt.Errorf("its frame does not read as one of format %d: %v", Format, err)
	}
	switch {
	case f.Call == "":
		return Frame{}, fmt.Errorf("its frame names no call")
	case len(f.Challenge) != ChallengeSize:
		return Frame{}, fmt.Errorf("its frame follows no challenge of %d bytes", ChallengeSize)
	case f.Count == 0:
		return Frame{}, fmt.Errorf("its frame is counted from 1, and says 0")
	}
	return f, nil
}

func (c Challenge) Written() []byte {
	return onWire(c)
}

func (g Greeting) Written() []byte {
	return onWire(g)
}

// invariant: a challenge is read strictly, and holds the bytes of one challenge exactly.
func ReadChallenge(raw []byte) (Challenge, error) {
	var c Challenge
	if err := strict(raw, &c); err != nil {
		return Challenge{}, fmt.Errorf("its challenge does not read as one of format %d: %v", Format, err)
	}
	if len(c.Challenge) != ChallengeSize {
		return Challenge{}, fmt.Errorf("its challenge holds %d bytes, not %d", len(c.Challenge), ChallengeSize)
	}
	return c, nil
}

// invariant: a greeting is read strictly, and holds a hello, a key and a proof, none empty; the hello itself is read
// by `ReadHello`, its format first.
func ReadGreeting(raw []byte) (Greeting, error) {
	var g Greeting
	if err := strict(raw, &g); err != nil {
		return Greeting{}, fmt.Errorf("its greeting does not read as one of format %d: %v", Format, err)
	}
	if len(g.Hello) == 0 || g.Key == "" || len(g.Proof) == 0 {
		return Greeting{}, fmt.Errorf("its greeting holds a hello, a key and a proof, and one is empty")
	}
	return g, nil
}

// invariant: an answer is read as strictly as a frame, and holds a document or a failure, never both or neither.
func ReadAnswer(raw []byte) (Answer, error) {
	var a Answer
	if err := strict(raw, &a); err != nil {
		return Answer{}, fmt.Errorf("its answer does not read as one of format %d: %v", Format, err)
	}
	if (a.Failure == nil) == (len(a.Document) == 0) {
		return Answer{}, fmt.Errorf("its answer holds a document or a failure, and holds %s", map[bool]string{true: "neither", false: "both"}[a.Failure == nil])
	}
	return a, nil
}

// invariant: a document read strictly holds every word its type names and no other, and nothing after it.
func Strict(raw []byte, into any) error {
	return strict(raw, into)
}

func strict(raw []byte, into any) error {
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(into); err != nil {
		return err
	}
	if decoder.More() {
		return fmt.Errorf("it holds more than one document")
	}
	return nil
}
