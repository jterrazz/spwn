package application

import (
	"context"
	"errors"
	"path/filepath"
	"regexp"
	"slices"
	"strings"

	"spwn.sh/core/engine/system/contract"
)

// value: git run through the door, found on Path alone, with Home as its home and nothing else of the process, and
// Ceiling, the folder of the copies, which it never climbs into to find a repository.
type Git struct {
	Runner  contract.Runner
	Path    string
	Home    string
	Ceiling string
}

// invariant: every run of git carries these words first and this environment whole: no system or global file of
// the owner is read, no hook runs, no protocol but https and ssh is spoken, and nothing asks at a terminal or for a
// password.
var (
	guarded = []string{"-c", "core.hooksPath=/dev/null", "-c", "protocol.allow=never", "-c", "protocol.https.allow=always", "-c", "protocol.ssh.allow=always"}
	sealed  = []string{
		"GIT_CONFIG_NOSYSTEM=1",
		"GIT_CONFIG_GLOBAL=/dev/null",
		"GIT_ALLOW_PROTOCOL=https:ssh",
		"GIT_TERMINAL_PROMPT=0",
		"GIT_ASKPASS=/usr/bin/false",
		"SSH_ASKPASS=/usr/bin/false",
		"GIT_SSH_COMMAND=ssh -o BatchMode=yes",
	}
)

var (
	reached = regexp.MustCompile(`^(https://[^\s@/]+/\S+|ssh://\S+|[A-Za-z0-9._-]+@[A-Za-z0-9.-]+:\S+)$`)
	commit  = regexp.MustCompile(`^[0-9a-f]{40,64}$`)

	ErrAddress = errors.New("an address git reaches over https or ssh alone")
	ErrCopy    = errors.New("a copy is a folder named by an absolute path")
	ErrCommit  = errors.New("a commit is named by its whole hash")
)

func (g Git) Clone(ctx context.Context, address, into string) error {
	if !reached.MatchString(address) {
		return ErrAddress
	}
	if !filepath.IsAbs(into) {
		return ErrCopy
	}
	_, err := g.run(ctx, "", "clone", "--quiet", "--no-checkout", "--no-tags", "--", address, into)
	return err
}

func (g Git) Fetch(ctx context.Context, address, copy string) (string, error) {
	if !reached.MatchString(address) {
		return "", ErrAddress
	}
	if !filepath.IsAbs(copy) {
		return "", ErrCopy
	}
	if _, err := g.run(ctx, copy, "fetch", "--quiet", "--no-tags", "--", address, "HEAD"); err != nil {
		return "", err
	}
	return g.hash(ctx, copy, "FETCH_HEAD")
}

func (g Git) Checkout(ctx context.Context, copy, at string) error {
	if !filepath.IsAbs(copy) {
		return ErrCopy
	}
	if !commit.MatchString(at) {
		return ErrCommit
	}
	_, err := g.run(ctx, copy, "checkout", "--quiet", "--force", "--detach", at)
	return err
}

func (g Git) Head(ctx context.Context, copy string) (string, error) {
	if !filepath.IsAbs(copy) {
		return "", ErrCopy
	}
	return g.hash(ctx, copy, "HEAD")
}

func (g Git) Changed(ctx context.Context, copy, from, to string) ([]string, error) {
	if !filepath.IsAbs(copy) {
		return nil, ErrCopy
	}
	if !commit.MatchString(from) || !commit.MatchString(to) {
		return nil, ErrCommit
	}
	said, err := g.run(ctx, copy, "diff", "--name-only", "--no-renames", from, to, "--")
	if err != nil {
		return nil, err
	}
	changed := strings.Fields(said)
	slices.Sort(changed)
	return changed, nil
}

func (g Git) hash(ctx context.Context, copy, of string) (string, error) {
	said, err := g.run(ctx, copy, "rev-parse", "--verify", "--end-of-options", of+"^{commit}")
	if err != nil {
		return "", err
	}
	hash := strings.TrimSpace(said)
	if !commit.MatchString(hash) {
		return "", contract.Failed.Of("git named no commit: " + hash)
	}
	return hash, nil
}

// invariant: git runs in the copy by `-C`, never by the folder of the engine, and never climbs into the folder of the
// copies to find a repository: a copy that holds none is a failure, never the repository of a folder above it. A run
// that ended on a failure is an error carrying what git said.
func (g Git) run(ctx context.Context, copy string, words ...string) (string, error) {
	args := slices.Clone(guarded)
	if copy != "" {
		args = append(args, "-C", copy)
	}
	env := append(slices.Clone(sealed), "PATH="+g.Path, "HOME="+g.Home, "GIT_CEILING_DIRECTORIES="+g.Ceiling)
	ran, err := g.Runner.Run(ctx, contract.Command{Program: "git", Args: append(args, words...), Env: env})
	switch {
	case err != nil:
		return "", err
	case ran.Exit != 0:
		return "", contract.Failed.Of(strings.TrimSpace("git " + words[0] + ": " + ran.Errors + " " + ran.Output))
	}
	return ran.Output, nil
}
