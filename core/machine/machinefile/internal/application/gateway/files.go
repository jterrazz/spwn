package gateway

import (
	"context"
	"encoding/json"
)

// value: the files of the project a Machinefile is read from: each top-level key with the document under it. A file
// the folder of the project does not give is refused as `machinefile.unreadable`, with the door's reason.
type Files interface {
	Read(ctx context.Context, name string) (keys map[string]json.RawMessage, found bool, err error)
}
