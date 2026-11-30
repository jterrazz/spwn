package documenttest

import (
	"bytes"
	"encoding/json"
	"fmt"
	"reflect"
	"slices"
	"strings"

	"spwn.sh/core/kernel/page"
)

// value: every closed list of a document, by the interface it is, with each kind of it: what a value of that list
// is read as, by the word it says under `kind`.
var closed = map[reflect.Type][]any{
	reflect.TypeFor[page.Block]():   {page.Notice{}, page.Tiles{}, page.Briefs{}, page.Table{}, page.Cards{}, page.Code{}, page.Holds{}, page.Words{}, page.Browser{}, page.Facts{}, page.Split{}, page.Steps{}, page.Form{}, page.Shares{}, page.List{}},
	reflect.TypeFor[page.Button]():  {page.Ask{}, page.Open{}},
	reflect.TypeFor[page.Cell]():    {page.Pressed{}, page.Amount{}, page.Meter{}, page.Spark{}, page.Instant{}, page.Badge{}, page.Duration{}, page.Named{}, page.Text{}},
	reflect.TypeFor[page.Control](): {page.Choice{}, page.Switch{}},
	reflect.TypeFor[page.Part]():    {page.Chip{}, page.Word{}},
	reflect.TypeFor[page.Preview](): {page.Rest{}, page.Screen{}, page.Trend{}, page.Swatches{}, page.Glyphs{}, page.Sketch{}},
	reflect.TypeFor[page.Reading](): {page.Measured{}, page.Said{}},
}

// invariant: each value of every closed list the kit reads, by the name of its type, so a proof holds the list whole.
func Kinds() []string {
	var named []string
	for _, kinds := range closed {
		for _, kind := range kinds {
			named = append(named, reflect.TypeOf(kind).Name())
		}
	}
	slices.Sort(named)
	return named
}

// invariant: a document written as the desktop app writes one is read into the kernel's own types, so the kernel
// judges it: each value of a closed list by the word under its `kind`, and a key the kernel has no place for refused.
func Document(raw []byte) (page.Document, error) {
	var document page.Document
	if err := into(raw, reflect.ValueOf(&document).Elem(), "document"); err != nil {
		return page.Document{}, err
	}
	return document, nil
}

func into(raw json.RawMessage, v reflect.Value, at string) error {
	if bytes.Equal(bytes.TrimSpace(raw), []byte("null")) {
		return nil
	}
	switch v.Kind() {
	case reflect.Interface:
		return intoClosed(raw, v, at)
	case reflect.Struct:
		var keys map[string]json.RawMessage
		if err := json.Unmarshal(raw, &keys); err != nil {
			return fmt.Errorf("%s: %w", at, err)
		}
		if err := ownKind(keys, v, at); err != nil {
			return err
		}
		return intoFields(keys, v, at)
	case reflect.Pointer:
		held := reflect.New(v.Type().Elem())
		if err := into(raw, held.Elem(), at); err != nil {
			return err
		}
		v.Set(held)
		return nil
	case reflect.Slice:
		var items []json.RawMessage
		if err := json.Unmarshal(raw, &items); err != nil {
			return fmt.Errorf("%s: %w", at, err)
		}
		list := reflect.MakeSlice(v.Type(), len(items), len(items))
		for i, item := range items {
			if err := into(item, list.Index(i), fmt.Sprintf("%s[%d]", at, i)); err != nil {
				return err
			}
		}
		v.Set(list)
		return nil
	}
	if err := json.Unmarshal(raw, v.Addr().Interface()); err != nil {
		return fmt.Errorf("%s: %w", at, err)
	}
	return nil
}

func intoClosed(raw json.RawMessage, v reflect.Value, at string) error {
	kinds, isClosed := closed[v.Type()]
	if !isClosed {
		return fmt.Errorf("%s: %s is no closed list of a document", at, v.Type())
	}
	var keys map[string]json.RawMessage
	if err := json.Unmarshal(raw, &keys); err != nil {
		return fmt.Errorf("%s: %w", at, err)
	}
	var said string
	if err := json.Unmarshal(keys["kind"], &said); err != nil {
		return fmt.Errorf("%s: says no kind", at)
	}
	delete(keys, "kind")
	for _, kind := range kinds {
		if word, err := kindOf(kind); err != nil || word != said {
			continue
		}
		held := reflect.New(reflect.TypeOf(kind)).Elem()
		if err := intoFields(keys, held, at+"."+said); err != nil {
			return err
		}
		v.Set(held)
		return nil
	}
	return fmt.Errorf("%s: the kind %q is none of %s", at, said, v.Type())
}

func intoFields(keys map[string]json.RawMessage, v reflect.Value, at string) error {
	for i := range v.NumField() {
		field := v.Type().Field(i)
		name, _, _ := strings.Cut(field.Tag.Get("json"), ",")
		raw, given := keys[name]
		if !given {
			continue
		}
		delete(keys, name)
		if err := into(raw, v.Field(i), at+"."+name); err != nil {
			return err
		}
	}
	if len(keys) > 0 {
		left := make([]string, 0, len(keys))
		for key := range keys {
			left = append(left, key)
		}
		slices.Sort(left)
		return fmt.Errorf("%s: the kernel has no place for %v", at, left)
	}
	return nil
}

// invariant: a value of a closed list held by its own type, as a card holds the switch a setting is changed with,
// invariant: still says its kind: the word is the one of its type, and it is read off before its fields.
func ownKind(keys map[string]json.RawMessage, v reflect.Value, at string) error {
	for _, kinds := range closed {
		for _, kind := range kinds {
			if reflect.TypeOf(kind) != v.Type() {
				continue
			}
			word, err := kindOf(kind)
			if err != nil {
				return err
			}
			var said string
			if err := json.Unmarshal(keys["kind"], &said); err != nil || said != word {
				return fmt.Errorf("%s: says the kind %q, where its place holds a %q", at, said, word)
			}
			delete(keys, "kind")
			return nil
		}
	}
	return nil
}

// invariant: the word a kind says is the one its own writing puts under `kind`: the kit never repeats it.
func kindOf(kind any) (string, error) {
	written, err := json.Marshal(kind)
	if err != nil {
		return "", err
	}
	var said struct {
		Kind string `json:"kind"`
	}
	if err := json.Unmarshal(written, &said); err != nil {
		return "", err
	}
	return said.Kind, nil
}
