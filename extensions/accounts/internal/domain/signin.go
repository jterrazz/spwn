package domain

import "strings"

type State string

const (
	SignedIn  State = "signed-in"
	SignedOut State = "signed-out"
	Expired   State = "expired"
)

// invariant: the provider's own program decides: it exits 0 and prints the account when someone is signed in, it
// exits with the status its entry declares when a sign-in no longer works, and anything else is nobody.
func Read(exit, expired int, printed string) (State, string) {
	switch {
	case exit == 0:
		return SignedIn, Redacted(strings.TrimSpace(printed))
	case expired != 0 && exit == expired:
		return Expired, ""
	}
	return SignedOut, ""
}

// invariant: an address is never shown whole: its first letter, then where it is.
func Redacted(who string) string {
	at := strings.Index(who, "@")
	if at < 1 {
		return who
	}
	return who[:1] + "…" + who[at:]
}
