package domain

import (
	"regexp"
	"strings"
	"unicode/utf8"
)

type State string

const (
	SignedIn  State = "signed-in"
	SignedOut State = "signed-out"
	Expired   State = "expired"
	// value: the provider's program answered in a way its entry does not mark: nothing is said of the sign-in.
	Unread State = "unread"
)

// value: how the provider's program says a state that is not a sign-in: its exit status, and words it prints then.
type Mark struct {
	Exit int
	Says string
}

// invariant: the provider's own program decides: it exits 0 and prints the account when someone is signed in, and
// says nobody is, or that a sign-in no longer works, as its entry marks them. Any other answer is unread, never a
// state it did not say. Nothing it printed is kept but an account's name.
func Read(exit int, printed string, signedOut, expired Mark) (State, string) {
	switch {
	case exit == 0:
		return SignedIn, Account(printed)
	case expired.marks(exit, printed):
		return Expired, ""
	case signedOut.marks(exit, printed):
		return SignedOut, ""
	}
	return Unread, ""
}

func (m Mark) marks(exit int, printed string) bool {
	return exit == m.Exit && strings.Contains(printed, m.Says)
}

// value: the longest name an account is kept with.
const longest = 64

// value: how the tokens of the services a provider signs in to begin: a printed word that begins so is a secret.
var tokenShapes = []string{"gho_", "ghp_", "ghu_", "ghs_", "ghr_", "github_pat_", "npm_", "sk-", "xox", "eyJ"}

// value: the shapes a token takes with no prefix, anywhere in a word: a UUID, as npm's older tokens are, and a run of
// 32 hex digits or more, as GitHub's classic tokens of 40 are.
var bareTokens = []*regexp.Regexp{
	regexp.MustCompile(`(?i)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}`),
	regexp.MustCompile(`(?i)[0-9a-f]{32,}`),
}

// invariant: what a program printed is kept as an account only when it reads as one: one word of letters, digits and
// `.`, `_`, `-`, `+` or `@`, at most 64 of them, shaped like no token, prefixed or bare. Anything else is withheld
// whole, and an address is never shown whole: its first letter, then where it is.
func Account(printed string) string {
	who := strings.TrimSpace(printed)
	if who == "" || utf8.RuneCountInString(who) > longest || strings.ContainsFunc(who, foreign) || tokenShaped(who) {
		return ""
	}
	return Redacted(who)
}

func foreign(r rune) bool {
	return !(r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z' || r >= '0' && r <= '9' || strings.ContainsRune("._-+@", r))
}

func tokenShaped(who string) bool {
	for _, shape := range tokenShapes {
		if strings.HasPrefix(who, shape) {
			return true
		}
	}
	for _, bare := range bareTokens {
		if bare.MatchString(who) {
			return true
		}
	}
	return false
}

// invariant: an address is never shown whole: its first letter, then where it is.
func Redacted(who string) string {
	at := strings.Index(who, "@")
	if at < 1 {
		return who
	}
	return who[:1] + "…" + who[at:]
}
