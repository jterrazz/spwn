package fake

import (
	"bytes"
	"context"
	"maps"
	"slices"
	"strings"
	"sync"

	"spwn.sh/core/kernel/record"
)

// value: a shelf held in the memory of the process, for the proofs of a brick that keeps a store.
type Shelf struct {
	mu   sync.Mutex
	rows map[string]map[string][]byte
}

func New() *Shelf {
	return &Shelf{rows: map[string]map[string][]byte{}}
}

func (s *Shelf) Put(_ context.Context, store, key string, document []byte) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.put(store, key, document)
	return nil
}

func (s *Shelf) put(store, key string, document []byte) {
	if s.rows[store] == nil {
		s.rows[store] = map[string][]byte{}
	}
	s.rows[store][key] = bytes.Clone(document)
}

func (s *Shelf) Get(_ context.Context, store, key string) ([]byte, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	document, found := s.rows[store][key]
	return bytes.Clone(document), found, nil
}

func (s *Shelf) List(_ context.Context, store string) ([]record.Row, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	rows := []record.Row{}
	for key, document := range s.rows[store] {
		rows = append(rows, record.Row{Store: store, Key: key, Document: bytes.Clone(document)})
	}
	slices.SortFunc(rows, func(a, b record.Row) int { return strings.Compare(a.Key, b.Key) })
	return rows, nil
}

func (s *Shelf) All(ctx context.Context) ([]record.Row, error) {
	s.mu.Lock()
	stores := slices.Sorted(maps.Keys(s.rows))
	s.mu.Unlock()
	var rows []record.Row
	for _, store := range stores {
		listed, _ := s.List(ctx, store)
		rows = append(rows, listed...)
	}
	return rows, nil
}

func (s *Shelf) Delete(_ context.Context, store, key string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.rows[store], key)
	return nil
}

func (s *Shelf) Amend(_ context.Context, store, key string, change func([]byte, bool) ([]byte, error)) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	current, found := s.rows[store][key]
	next, err := change(bytes.Clone(current), found)
	if err != nil {
		return err
	}
	s.put(store, key, next)
	return nil
}

func (s *Shelf) Empty(_ context.Context, stores ...string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, store := range stores {
		delete(s.rows, store)
	}
	return nil
}

// value: a row written as it is, judged by nothing, as a document another build wrote or a damaged one stands.
func (s *Shelf) Plant(store, key string, document []byte) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.put(store, key, document)
}
