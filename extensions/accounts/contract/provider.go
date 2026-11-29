package contract

// value: the kind of store entry this extension owns. A provider is added as one entry, with no code and no rebuild.
const Kind = "sign-in"

// value: one service a machine can be signed in to, as its entry declares it: the three commands of the provider's
// own program, run on the machine. `who` prints the account and exits 0 when someone is signed in; it exits with
// `expired-exit` when a sign-in is there and no longer works.
type Provider struct {
	Name    string   `json:"name"`
	Label   string   `json:"label"`
	Who     []string `json:"who"`
	Expired int      `json:"expired-exit"`
	SignIn  []string `json:"sign-in"`
	SignOut []string `json:"sign-out"`
}
