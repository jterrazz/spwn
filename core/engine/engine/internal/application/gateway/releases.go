package gateway

import "context"

// value: one release of Spwn as its page names it: its version, where its archive is fetched, and the sum of that
// archive's bytes, as SHA-256 in hexadecimal.
type Release struct {
	Version string
	Archive string
	Sum     string
}

// value: the page of releases, the one place on the network the engine asks for a newer version of itself.
type Releases interface {
	// invariant: the newest release of the line, as the page answers it now; an ask cut short by its context answers
	// the context's error and nothing else.
	Latest(ctx context.Context, channel string) (Release, error)
	// invariant: the bytes of a release's archive, never more than most.
	Fetch(ctx context.Context, release Release, most int) ([]byte, error)
}
