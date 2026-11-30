package schema

import (
	"encoding/json"
	"fmt"
	"reflect"
	"slices"
)

// value: a closed list a Go document holds on the wire, which reflection cannot read: the words of a named text, or
// the variants of an interface, each by the word it writes under its key. A named text that takes any word is
// declared open, with no words.
type Closed struct {
	Type     reflect.Type
	Words    []string
	Open     bool
	Key      string
	Variants []Variant
}

// value: one variant of an interface: the word it writes under the key of its list, and its type.
type Variant struct {
	Word string
	Type reflect.Type
}

// value: a named text of a closed list of words.
func WordsOf[T ~string](words ...T) Closed {
	listed := make([]string, len(words))
	for i, word := range words {
		listed[i] = string(word)
	}
	return Closed{Type: reflect.TypeFor[T](), Words: listed}
}

// value: a named text that takes any word: nothing about its words is part of the wire.
func OpenText[T ~string]() Closed {
	return Closed{Type: reflect.TypeFor[T](), Open: true}
}

// invariant: a variant's word is read from its own JSON, the value of the key it writes first, so the list says
// what the wire says and no word is typed twice; a variant that writes no word under the key panics when declared.
func VariantsOf[I any](key string, variants ...I) Closed {
	closed := Closed{Type: reflect.TypeFor[I](), Key: key}
	for _, variant := range variants {
		written, err := json.Marshal(variant)
		if err != nil {
			panic(fmt.Sprintf("schema: the variant %T of %s does not write: %v", variant, closed.Type, err))
		}
		var keys map[string]json.RawMessage
		var word string
		if json.Unmarshal(written, &keys) != nil || json.Unmarshal(keys[key], &word) != nil || word == "" {
			panic(fmt.Sprintf("schema: the variant %T of %s writes no word under `%s`: %s", variant, closed.Type, key, written))
		}
		if slices.ContainsFunc(closed.Variants, func(v Variant) bool { return v.Word == word }) {
			panic(fmt.Sprintf("schema: two variants of %s write the word `%s`", closed.Type, word))
		}
		closed.Variants = append(closed.Variants, Variant{Word: word, Type: reflect.TypeOf(variant)})
	}
	return closed
}
