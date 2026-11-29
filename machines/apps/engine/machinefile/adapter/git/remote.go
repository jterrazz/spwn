package git

import (
	"context"
	"errors"
	"path/filepath"
	"strings"
	"time"

	"github.com/jterrazz/studio-station/apps/engine/machinefile/contract"
	"github.com/jterrazz/studio-station/apps/engine/platform/local"
)

// value: how long a repository is given to say where its branch is.
const reachTimeout = time.Minute

// value: what git says, lower-cased, when a repository wants a sign-in it
// was not given: its own prompt refused, the name or the password it could
// not read, a sign-in the far side turned down, a key ssh was refused.
func signInWords() []string {
	return []string{"terminal prompts disabled", "could not read username", "could not read password", "authentication failed", "permission denied"}
}

type Remote struct {
	run   local.Runner
	fs    local.FS
	cache string
}

var _ contract.Remote = Remote{}

func NewRemote(run local.Runner, fsys local.FS, cache string) Remote {
	// value: the repositories asked from this machine, and the cache its
	// sources are cloned into, `<cache>/sources/<name>`.
	return Remote{run: run, fs: fsys, cache: cache}
}

func (r Remote) Reach(ctx context.Context, src contract.SharedSource) error {
	// invariant: the repository is asked with `git ls-remote`, which clones
	// and writes nothing, under the same refusals every git run of a source
	// has (quiet), its url after `--`, and with git's own prompt off
	// (GIT_TERMINAL_PROMPT=0), so a repository that wants a name and a
	// password ends the run instead of asking them. What git said is never
	// repeated for a sign-in. A clone already standing in the source's
	// folder is asked the url it was cloned from first: one of another url
	// would be read as this source, so it is refused before the url is asked.
	gone := func(cause error) error { return &contract.UnavailableError{Source: src.Name, Cause: cause} }
	dir := filepath.Join(r.cache, "sources", src.Name)
	if _, missing := r.fs.Stat(filepath.Join(dir, ".git")); missing == nil {
		out, err := r.run.Output(ctx, local.Cmd{
			Name: "git", Args: append(append([]string{"-C", dir}, quiet()...), "remote", "get-url", "origin"),
			Env: alone(),
		})
		ways := ": add this source under another name, or move that folder away and Machines clones this one there"
		switch {
		case err != nil:
			return gone(err)
		case out.ExitCode != 0:
			return gone(errors.New("the folder " + dir + " holds a clone that names no origin, so Machines cannot tell which repository it is of" + ways))
		case !sameURL(strings.TrimSpace(out.Stdout), src.URL):
			return gone(errors.New("the clone standing at " + dir + " was made from a url that differs from the one given, even if both name one repository" + ways))
		}
	}
	out, err := r.run.Output(ctx, local.Cmd{
		Name: "git", Args: append(quiet(), "ls-remote", "--quiet", "--", src.URL, "HEAD"),
		Env: []string{"GIT_TERMINAL_PROMPT=0"}, Timeout: reachTimeout,
	})
	switch {
	case err != nil:
		return gone(err)
	case out.ExitCode != 0 && asksSignIn(out.Stderr):
		return &contract.SignInError{Source: src.Name, URL: src.URL}
	case out.ExitCode != 0:
		return gone(errors.New(strings.TrimSpace(out.Stderr)))
	}
	head, _, _ := strings.Cut(strings.TrimSpace(out.Stdout), "\t")
	if !commit.MatchString(head) {
		return gone(errors.New("its default branch holds no commit"))
	}
	return nil
}

// value: what a git run is given to read a clone's own url as the clone
// holds it: no file of the owner's nor of the system is read, so a
// `url.<base>.insteadOf` rule there does not rewrite what git answers.
func alone() []string { return []string{"GIT_CONFIG_GLOBAL=/dev/null", "GIT_CONFIG_NOSYSTEM=1"} }

// invariant: two urls are the same url when they are the same text once
// a trailing slash, then a trailing `.git`, then a trailing slash are
// taken off each; nothing else is read as the same: not a letter's case,
// not another scheme, not another way to write an address. So urls that
// differ may still name one repository, and a refusal says only that they
// differ.
func sameURL(a, b string) bool {
	bare := func(u string) string {
		return strings.TrimSuffix(strings.TrimSuffix(strings.TrimSuffix(u, "/"), ".git"), "/")
	}
	return bare(a) == bare(b)
}

func asksSignIn(stderr string) bool {
	said := strings.ToLower(stderr)
	for _, w := range signInWords() {
		if strings.Contains(said, w) {
			return true
		}
	}
	return false
}
