package application

import (
	"context"
	"slices"
	"strings"
	"sync"

	"spwn.sh/core/engine/memory/contract"
	"spwn.sh/core/kernel/record"
)

// value: the memory as its calls answer it: the stores the program declared, and the shelf once the engine opened it.
type Memory struct {
	Stores []record.Store
	Shelf  record.Shelf
}

// invariant: the dump prints every row the memory holds, whichever brick declared its store, sorted by store then
// key, each document as it was judged when it was written: what is printed is what is kept, and nothing else of the
// program.
func (m Memory) Dump(ctx context.Context, in contract.DumpInput) (contract.Dump, error) {
	var rows []record.Row
	var err error
	switch {
	case in.Store == "":
		rows, err = m.Shelf.All(ctx)
	case !slices.ContainsFunc(m.Stores, func(s record.Store) bool { return s.Name == in.Store }):
		return contract.Dump{}, contract.NoStore.Of(in.Store)
	default:
		rows, err = m.Shelf.List(ctx, in.Store)
	}
	if err != nil {
		return contract.Dump{}, err
	}
	dump := contract.Dump{Rows: make([]contract.Row, len(rows))}
	for i, row := range rows {
		dump.Rows[i] = contract.Row{Store: row.Store, Key: row.Key, Document: string(row.Document)}
	}
	return dump, nil
}

// invariant: a reset empties, in one step, every store declared as filled again by the program, and reaches no store
// that is kept and no row of a store the program does not declare.
func (m Memory) Reset(ctx context.Context, _ contract.ResetInput) (contract.Reset, error) {
	emptied := []string{}
	for _, store := range m.Stores {
		if store.Keeping == record.Refillable {
			emptied = append(emptied, store.Name)
		}
	}
	slices.SortFunc(emptied, strings.Compare)
	if err := m.Shelf.Empty(ctx, emptied...); err != nil {
		return contract.Reset{}, err
	}
	return contract.Reset{Emptied: emptied}, nil
}

// value: the memory read with no engine where none was ever made: it holds no row, and takes no write.
type Nothing struct{}

func (Nothing) Put(context.Context, string, string, []byte) error { return contract.Closed.Of("") }
func (Nothing) Get(context.Context, string, string) ([]byte, bool, error) {
	return nil, false, nil
}
func (Nothing) List(context.Context, string) ([]record.Row, error) { return []record.Row{}, nil }
func (Nothing) All(context.Context) ([]record.Row, error)          { return []record.Row{}, nil }
func (Nothing) Delete(context.Context, string, string) error       { return contract.Closed.Of("") }
func (Nothing) Amend(context.Context, string, string, func([]byte, bool) ([]byte, error)) error {
	return contract.Closed.Of("")
}
func (Nothing) Empty(context.Context, ...string) error { return contract.Closed.Of("") }
func (Nothing) Rekey(context.Context, string, string, []string, func(string, []byte) ([]byte, error)) error {
	return contract.Closed.Of("")
}

// value: the shelf as the program holds it from its composition: none until the engine opens the memory in its folder,
// and every call refused as closed until then.
type Held struct {
	mu    sync.RWMutex
	shelf record.Shelf
}

func (h *Held) Hold(shelf record.Shelf) {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.shelf = shelf
}

func (h *Held) held() (record.Shelf, error) {
	h.mu.RLock()
	defer h.mu.RUnlock()
	if h.shelf == nil {
		return nil, contract.Closed.Of("")
	}
	return h.shelf, nil
}

func (h *Held) Put(ctx context.Context, store, key string, document []byte) error {
	shelf, err := h.held()
	if err != nil {
		return err
	}
	return shelf.Put(ctx, store, key, document)
}

func (h *Held) Get(ctx context.Context, store, key string) ([]byte, bool, error) {
	shelf, err := h.held()
	if err != nil {
		return nil, false, err
	}
	return shelf.Get(ctx, store, key)
}

func (h *Held) List(ctx context.Context, store string) ([]record.Row, error) {
	shelf, err := h.held()
	if err != nil {
		return nil, err
	}
	return shelf.List(ctx, store)
}

func (h *Held) All(ctx context.Context) ([]record.Row, error) {
	shelf, err := h.held()
	if err != nil {
		return nil, err
	}
	return shelf.All(ctx)
}

func (h *Held) Delete(ctx context.Context, store, key string) error {
	shelf, err := h.held()
	if err != nil {
		return err
	}
	return shelf.Delete(ctx, store, key)
}

func (h *Held) Amend(ctx context.Context, store, key string, change func([]byte, bool) ([]byte, error)) error {
	shelf, err := h.held()
	if err != nil {
		return err
	}
	return shelf.Amend(ctx, store, key, change)
}

func (h *Held) Rekey(ctx context.Context, from, to string, stores []string, change func(string, []byte) ([]byte, error)) error {
	shelf, err := h.held()
	if err != nil {
		return err
	}
	return shelf.Rekey(ctx, from, to, stores, change)
}

func (h *Held) Empty(ctx context.Context, stores ...string) error {
	shelf, err := h.held()
	if err != nil {
		return err
	}
	return shelf.Empty(ctx, stores...)
}
