package record

import (
	"bytes"
	"errors"
)

// value: one store's part in a rekey: for each row the store keeps, the key and the document the row takes, or moved
// false for a row left as it is.
type Move struct {
	Store string
	Row   func(key string, document []byte) (to string, next []byte, moved bool, err error)
}

// value: what one store does with its rows when a name its keys or its documents hold becomes another: the move a
// rekey runs for it. The brick that keeps the store owns its carry, since it alone knows where its keys and its
// documents hold the name.
type Carry func(from, to string) Move

// value: the carry of a store keyed by the name alone: its row at from moves to to, its document as it is.
func Keyed(store string) Carry {
	return func(from, to string) Move {
		return Move{Store: store, Row: func(key string, document []byte) (string, []byte, bool, error) {
			return to, document, key == from, nil
		}}
	}
}

// invariant: a rekey is planned before any row is written: every row of every store named is offered to its move once,
// and a move that fails refuses the whole step. A row moved off its key leaves it, and a row that lands on a key a row
// left in place keeps, or that another moved row lands on too, refuses the whole step, `Held`. A store is named once.
// The plan answers the rows to delete, then the rows to write, which an adapter applies in one step.
func Planned(moves []Move, list func(store string) ([]Row, error)) (gone, written []Row, err error) {
	named := map[string]bool{}
	for _, move := range moves {
		if named[move.Store] {
			return nil, nil, errors.New("a rekey names the store " + move.Store + " twice")
		}
		named[move.Store] = true
		rows, err := list(move.Store)
		if err != nil {
			return nil, nil, err
		}
		left, landing := map[string]bool{}, map[string]bool{}
		var into []Row
		for _, row := range rows {
			to, next, moved, err := move.Row(row.Key, bytes.Clone(row.Document))
			if err != nil {
				return nil, nil, err
			}
			if !moved {
				left[row.Key] = true
				continue
			}
			if landing[to] {
				return nil, nil, Held.Of(move.Store + "/" + to)
			}
			landing[to] = true
			if to != row.Key {
				gone = append(gone, Row{Store: move.Store, Key: row.Key})
			}
			into = append(into, Row{Store: move.Store, Key: to, Document: next})
		}
		for _, row := range into {
			if left[row.Key] {
				return nil, nil, Held.Of(move.Store + "/" + row.Key)
			}
		}
		written = append(written, into...)
	}
	return gone, written, nil
}
