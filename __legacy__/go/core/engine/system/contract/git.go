package contract

import "context"

// value: git, as a typed program of the door: each step one fixed command, never a shell, and none of the owner's
// configuration, hooks or prompts. A copy is a folder an absolute path names; an address is reached over https or
// ssh alone.
type Git interface {
	// invariant: a clone leaves a copy whose files are not yet laid; nothing is laid until Checkout.
	Clone(ctx context.Context, address, into string) error
	// value: takes the newest commit of the address's default branch into the copy, and answers it; the files of the
	// copy are left as they were.
	Fetch(ctx context.Context, address, copy string) (commit string, err error)
	// value: lays the files of a commit in the copy, replacing what it held.
	Checkout(ctx context.Context, copy, commit string) error
	Head(ctx context.Context, copy string) (commit string, err error)
	// value: the files that differ between two commits of the copy, by their path in the repository, sorted.
	Changed(ctx context.Context, copy, from, to string) ([]string, error)
}
