package terminal

import (
	"context"
	"os"

	"spwn.sh/core/engine/link"
)

// value: a session carried between this process's standard streams and a machine's port 22 at the address handed.
func Carry(ctx context.Context, address string) error {
	return link.Carry(ctx, address, os.Stdin, os.Stdout)
}
