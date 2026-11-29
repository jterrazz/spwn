package contract

import "encoding/json"

// value: the files of the project a Machinefile is read from: each top-level key with the document under it.
type Files interface {
	Read(name string) (keys map[string]json.RawMessage, found bool, err error)
}
