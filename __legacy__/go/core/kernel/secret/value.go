package secret

import (
	"fmt"
	"strconv"
)

// value: the word a withheld secret reads as, on every surface.
const Marker = "withheld"

// invariant: a secret prints, formats and marshals as the name it was held under, or as Marker with none, never in
// clear; it opens through Reveal alone, and it is never read from a document. The clear bytes live in a closure: fmt
// prints a func as an address at any depth and under any verb, so a Value in an unexported field, printed without its
// methods, still shows no byte.
type Value struct {
	name string
	open func() []byte
}

func Hold(name string, plain []byte) Value {
	kept := append([]byte(nil), plain...)
	return Value{name: name, open: func() []byte { return kept }}
}

// value: the one door to the clear bytes: a copy, for the point that writes them where they are used.
func (v Value) Reveal() []byte {
	if v.open == nil {
		return nil
	}
	return append([]byte(nil), v.open()...)
}

func (v Value) Empty() bool { return v.open == nil || len(v.open()) == 0 }

func (v Value) String() string {
	if v.name == "" {
		return Marker
	}
	return v.name
}

func (v Value) GoString() string {
	return "secret.Value(" + strconv.Quote(v.String()) + ")"
}

func (v Value) Format(f fmt.State, verb rune) {
	shown := v.String()
	switch {
	case verb == 'q':
		shown = strconv.Quote(shown)
	case verb == 'v' && f.Flag('#'):
		shown = v.GoString()
	}
	_, _ = f.Write([]byte(shown))
}

func (v Value) MarshalJSON() ([]byte, error) {
	return []byte(strconv.Quote(v.String())), nil
}

func (v Value) MarshalText() ([]byte, error) {
	return []byte(v.String()), nil
}

// invariant: a document that crossed holds the place of a secret, never one: whatever it says there is read as a value
// that holds nothing and says `withheld`, so a document read back is read whole, and no byte sent is ever held.
func (v *Value) UnmarshalJSON([]byte) error {
	*v = Value{}
	return nil
}

func (v *Value) UnmarshalText([]byte) error {
	*v = Value{}
	return nil
}
