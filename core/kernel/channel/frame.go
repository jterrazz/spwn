package channel

import (
	"bytes"
	"encoding/json"
	"fmt"
)

// value: one call asked over a link: the call by its name and its input, and nothing else. Who asks is the
// transport's to say, from the key it proved, so no word of a frame names a device, an owner or a place.
type Frame struct {
	Call  string          `json:"call"`
	Input json.RawMessage `json:"input"`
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
	if f.Call == "" {
		return Frame{}, fmt.Errorf("its frame names no call")
	}
	return f, nil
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
