package record

import (
	"bytes"
	"context"
	"maps"
	"slices"
	"strings"
	"sync"
)

// value: a shelf held in the memory of the process and lost with it, for the proofs of a brick that keeps a store;
// it passes the contract every shelf passes.
type Process struct {
	mu   sync.Mutex
	rows map[string]map[string][]byte
}

func InProcess() *Process {
	return &Process{rows: map[string]map[string][]byte{}}
}

func (s *Process) Put(_ context.Context, store, key string, document []byte) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.put(store, key, document)
	return nil
}

func (s *Process) put(store, key string, document []byte) {
	if s.rows[store] == nil {
		s.rows[store] = map[string][]byte{}
	}
	s.rows[store][key] = bytes.Clone(document)
}

func (s *Process) Get(_ context.Context, store, key string) ([]byte, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	document, found := s.rows[store][key]
	return bytes.Clone(document), found, nil
}

func (s *Process) List(_ context.Context, store string) ([]Row, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	rows := []Row{}
	for key, document := range s.rows[store] {
		rows = append(rows, Row{Store: store, Key: key, Document: bytes.Clone(document)})
	}
	slices.SortFunc(rows, func(a, b Row) int { return strings.Compare(a.Key, b.Key) })
	return rows, nil
}

func (s *Process) All(ctx context.Context) ([]Row, error) {
	var rows []Row
	for _, store := range s.stores() {
		listed, _ := s.List(ctx, store)
		rows = append(rows, listed...)
	}
	return rows, nil
}

func (s *Process) stores() []string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return slices.Sorted(maps.Keys(s.rows))
}

func (s *Process) Delete(_ context.Context, store, key string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.rows[store], key)
	return nil
}

func (s *Process) Amend(_ context.Context, store, key string, change func([]byte, bool) ([]byte, error)) error {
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

func (s *Process) Empty(_ context.Context, stores ...string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, store := range stores {
		delete(s.rows, store)
	}
	return nil
}

func (s *Process) Rekey(_ context.Context, moves []Move) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	gone, written, err := Planned(moves, func(store string) ([]Row, error) {
		rows := []Row{}
		for key, document := range s.rows[store] {
			rows = append(rows, Row{Store: store, Key: key, Document: bytes.Clone(document)})
		}
		slices.SortFunc(rows, func(a, b Row) int { return strings.Compare(a.Key, b.Key) })
		return rows, nil
	})
	if err != nil {
		return err
	}
	for _, row := range gone {
		delete(s.rows[row.Store], row.Key)
	}
	for _, row := range written {
		s.put(row.Store, row.Key, row.Document)
	}
	return nil
}

// value: a row written as it is, judged by nothing, as a document another build wrote or a damaged one stands.
func (s *Process) Plant(store, key string, document []byte) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.put(store, key, document)
}
