package contract

import (
	"context"
	"io/fs"
	"regexp"
	"strconv"
	"strings"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
)

// value: a source's url as git may be given it: `https://`, `ssh://` or
// scp-style `user@domain:path`; the first character is never a dash, and
// `file://`, `ext::`, a path or any other scheme is no url of a source.
var remote = regexp.MustCompile(`^(?:https://[^\s/]|ssh://[^\s/]|[A-Za-z0-9._-]+@[A-Za-z0-9.-]+:[^\s:])`)

func IsRemote(url string) bool { return remote.MatchString(url) }

// value: a shared source a command refuses to register, said as the
// problem its owner reads.

type SourceError struct{ Problem string }

func (e *SourceError) Error() string { return e.Problem }

func (s SharedSource) Check() error {
	// invariant: a source is registered only as it can be read: its name a
	// Machinefile's kind of name, its url one git is given, its folder
	// relative and never climbing. A url that carries a sign-in (a name
	// before an https address, a password before any) is refused, and so is
	// one with a query or a fragment, where a token rides as well; the
	// refusal never repeats the url: preferences.json holds no secret.
	switch {
	case !catalog.IsMachinefileName(s.Name):
		return &SourceError{Problem: "its name " + strconv.Quote(s.Name) + " is no name: lower-case words joined by dashes (`studio`)"}
	case !IsRemote(s.URL):
		return &SourceError{Problem: "its url " + strconv.Quote(s.URL) + " is no url Machines clones: https://, ssh:// or user@domain:path"}
	case signsIn(s.URL):
		return &SourceError{Problem: "its url carries a sign-in, and Machines keeps no secret: give the url without it, and let git sign in on this machine"}
	case strings.ContainsAny(s.URL, "?#"):
		return &SourceError{Problem: "its url carries a query or a fragment (what follows a `?` or a `#`), which a repository's address needs neither of and where a token may ride: give the url without it"}
	case s.Path != "" && (!fs.ValidPath(s.Path) || s.Path == "."):
		return &SourceError{Problem: "its folder " + strconv.Quote(s.Path) + " is no folder of the repository: relative and with no `..` (`infra`)"}
	}
	return nil
}

// value: whether a url names who signs in: anything before the `@` of an
// https address, or a password (`name:password@`) before an ssh one.
func signsIn(url string) bool {
	scheme, rest, ok := strings.Cut(url, "://")
	if !ok {
		return false
	}
	authority, _, _ := strings.Cut(rest, "/")
	at := strings.LastIndex(authority, "@")
	if at < 0 {
		return false
	}
	return scheme == "https" || strings.Contains(authority[:at], ":")
}

type Remote interface {
	// invariant: Reach asks the repository at a source's url for the commit
	// its default branch is at, and writes nothing: no clone, no preference.
	// It asks nobody for a password: a repository that wants a sign-in this
	// machine does not hold is a *SignInError. A url that does not answer,
	// one that names no repository, a default branch with no commit, and a
	// clone made from a url that differs, or one that names no origin,
	// standing where this source's would be made are each an
	// *UnavailableError.
	Reach(ctx context.Context, src SharedSource) error
}

// value: a shared source whose repository asks a sign-in git does not
// hold on this machine.

type SignInError struct{ Source, URL string }

func (e *SignInError) Error() string {
	return "the source " + e.Source + " asks a sign-in git does not hold on this machine"
}
