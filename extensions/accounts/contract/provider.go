package contract

// value: the kind of store entry this extension owns. A provider is added as one entry, with no code and no rebuild.
const Kind = "sign-in"

// value: one service a machine can be signed in to, as its entry declares it: the three commands of the provider's
// own program, run on the machine. `who` prints the account and exits 0 when someone is signed in; how it says that
// nobody is, and that a sign-in is there and no longer works, are its two marks.
type Provider struct {
	Name      string   `json:"name"`
	Label     string   `json:"label"`
	Who       []string `json:"who"`
	SignedOut Mark     `json:"signed-out"`
	Expired   Mark     `json:"expired"`
	SignIn    []string `json:"sign-in"`
	SignOut   []string `json:"sign-out"`
}

// value: how `who` says a state that is not a sign-in: the status it exits with, and the words it prints then, when
// that status alone says more than one thing.
type Mark struct {
	Exit int    `json:"exit"`
	Says string `json:"says,omitempty"`
}
