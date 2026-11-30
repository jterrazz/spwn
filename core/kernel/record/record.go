package record

import (
	"context"
	"regexp"
	"strings"

	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/schema"
)

// value: what emptying the program's memory does to a store: a store only the owner could fill again is kept, and
// one the program fills again by itself is emptied.
type Keeping string

const (
	// value: what only the owner can redo; a reset never reaches it, and a change of its shape owes a step.
	Kept Keeping = "kept"
	// value: what the program fills again by itself; a reset empties it.
	Refillable Keeping = "refillable"
)

// value: one store of documents, declared once by the brick that keeps it: its name, `<noun>.<store>`, what a reset
// does to it, and the one description each of its documents is read by.
type Store struct {
	Name     string
	Keeping  Keeping
	Document schema.Described
}

// value: one document as it is kept: its store, its key in that store, and its bytes, written as they were judged.
type Row struct {
	Store    string
	Key      string
	Document []byte
}

// value: what keeps the rows of every store, as an adapter answers it. Each write is atomic alone: it lands whole or
// not at all. A list is sorted by key, and every row of every store by store, then key, the bytes of each name
// compared. An amend reads and writes one row in one step, so two amends never interleave; a change that fails
// writes nothing. Emptying several stores is one step too, and so is a rekey.
// invariant: a rekey moves, in one step, the row kept at from in each store named to the key to, its document what
// change answers for it; a store with no row at from is left as it is. A store that keeps a row at to already refuses
// the whole step, `Held`, and a change that fails refuses it too: either every row moved, or none did.
type Shelf interface {
	Put(ctx context.Context, store, key string, document []byte) error
	Get(ctx context.Context, store, key string) (document []byte, found bool, err error)
	List(ctx context.Context, store string) ([]Row, error)
	All(ctx context.Context) ([]Row, error)
	Delete(ctx context.Context, store, key string) error
	Amend(ctx context.Context, store, key string, change func(current []byte, found bool) ([]byte, error)) error
	Empty(ctx context.Context, stores ...string) error
	Rekey(ctx context.Context, from, to string, stores []string, change func(store string, current []byte) ([]byte, error)) error
}

var (
	Unfit = failure.Mode{
		Code:   "record.unfit",
		Type:   failure.Refused,
		When:   "the document does not fit the description of its store, so it is not written",
		Repair: "write the document its store describes: the refusal above says which key is wrong",
	}
	Damaged = failure.Mode{
		Code:   "record.damaged",
		Type:   failure.Failed,
		When:   "a document kept in the store no longer fits its description, so it is not read and nothing is written over it",
		Repair: "print the memory to read the document, then report it: the store owes a step that reads it",
	}
	Held = failure.Mode{
		Code:   "record.held",
		Type:   failure.Refused,
		When:   "a document is kept at that key already, so nothing was moved onto it",
		Repair: "pick a key no document is kept at",
	}
)

// invariant: a store is named `<noun>.<store>`, keeps or refills, and is read by a description, or declaring it
// panics: a store that cannot be judged is refused when the program is composed.
var named = regexp.MustCompile(`^[a-z][a-z0-9-]*\.[a-z][a-z0-9-]*$`)

// value: a description that reads a document as T, which a document of the schema is; a store is declared with the
// one its brick describes.
type Reading[T any] interface {
	schema.Described
	Parse(file string, raw []byte) (T, *schema.Node, schema.Refusals)
	Judge(file string, raw []byte) (*schema.Node, schema.Refusals)
}

// value: a store whose documents are read as T.
type Book[T any] struct {
	Store    Store
	document Reading[T]
	shelf    Shelf
}

// value: one document of a book, read, with its key.
type Entry[T any] struct {
	Key      string
	Document T
}

func Declare[T any](name string, keeping Keeping, document Reading[T]) Store {
	if !named.MatchString(name) {
		panic("record: " + name + " is not named <noun>.<store>")
	}
	if keeping != Kept && keeping != Refillable {
		panic("record: " + name + " neither keeps nor refills")
	}
	return Store{Name: name, Keeping: keeping, Document: document}
}

// invariant: a book reads and writes its own store alone, each document through its description.
func Open[T any](store Store, document Reading[T], shelf Shelf) Book[T] {
	if store.Document.Named() != document.Named() {
		panic("record: " + store.Name + " is not read by " + document.Named())
	}
	return Book[T]{Store: store, document: document, shelf: shelf}
}

// invariant: a document is judged before it is written, and one that does not fit is refused with every sentence
// of its refusal and leaves the store as it was.
func (b Book[T]) Put(ctx context.Context, key string, document []byte) error {
	if err := b.judged(key, document); err != nil {
		return err
	}
	return b.shelf.Put(ctx, b.Store.Name, key, document)
}

func (b Book[T]) Get(ctx context.Context, key string) (T, bool, error) {
	var read T
	raw, found, err := b.shelf.Get(ctx, b.Store.Name, key)
	if err != nil || !found {
		return read, found, err
	}
	read, err = b.read(key, raw)
	return read, err == nil, err
}

// invariant: a listing reads every document it can: a damaged one is skipped and its key named, so one bad row
// never hides the others.
func (b Book[T]) List(ctx context.Context) (entries []Entry[T], damaged []string, err error) {
	rows, err := b.shelf.List(ctx, b.Store.Name)
	if err != nil {
		return nil, nil, err
	}
	for _, row := range rows {
		read, err := b.read(row.Key, row.Document)
		if err != nil {
			damaged = append(damaged, row.Key)
			continue
		}
		entries = append(entries, Entry[T]{Key: row.Key, Document: read})
	}
	return entries, damaged, nil
}

// invariant: an amend is handed the document as it is read, and what it answers is judged before it is written, in
// the same step; a damaged document is never written over.
func (b Book[T]) Amend(ctx context.Context, key string, change func(current T, found bool) ([]byte, error)) error {
	return b.shelf.Amend(ctx, b.Store.Name, key, func(raw []byte, found bool) ([]byte, error) {
		var current T
		if found {
			read, err := b.read(key, raw)
			if err != nil {
				return nil, err
			}
			current = read
		}
		next, err := change(current, found)
		if err != nil {
			return nil, err
		}
		if err := b.judged(key, next); err != nil {
			return nil, err
		}
		return next, nil
	})
}

func (b Book[T]) Delete(ctx context.Context, key string) error {
	return b.shelf.Delete(ctx, b.Store.Name, key)
}

func (b Book[T]) judged(key string, document []byte) error {
	if _, refusals := b.document.Judge(b.Store.Name+"/"+key, document); len(refusals) > 0 {
		return Unfit.Because(b.Store.Name+"/"+key, refusals)
	}
	return nil
}

func (b Book[T]) read(key string, raw []byte) (T, error) {
	read, _, refusals := b.document.Parse(b.Store.Name+"/"+key, raw)
	if len(refusals) > 0 {
		return read, Damaged.Of(b.Store.Name + "/" + key + ": " + strings.Join(refusals.Sentences(), "; "))
	}
	return read, nil
}
