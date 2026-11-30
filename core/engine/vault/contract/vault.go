package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/schema"
)

type ListInput struct{}

type AddInput struct {
	Name       string `json:"name" call:"argument" help:"the name you give the secret"`
	Kind       string `json:"kind" call:"flag" help:"what it is: password, token or key; token when none"`
	FromSignIn string `json:"from-sign-in" call:"flag" help:"take this Mac's own sign-in to that service, and ask nothing"`
}

type RemoveInput struct {
	Secret string `json:"secret" call:"argument" help:"the name of a secret, as vault list says it"`
}

type GrantInput struct {
	Secret string `json:"secret" call:"argument" help:"the name of a secret, as vault list says it"`
	To     string `json:"to" call:"flag" help:"a machine of this Mac, which receives it"`
}

type RevokeInput struct {
	Secret string `json:"secret" call:"argument" help:"the name of a secret, as vault list says it"`
	From   string `json:"from" call:"flag" help:"the machine of this Mac that loses it"`
}

// value: one secret as every reader sees it: its name, its kind, the machines of this Mac it is granted to, sorted,
// and when it was kept, in UTC. Never its value: no call answers one.
type Row struct {
	Name    string   `json:"name"`
	Kind    string   `json:"kind"`
	Granted []string `json:"granted"`
	Added   string   `json:"added"`
}

// value: the secrets this Mac keeps, in the order they were kept; empty, never absent.
type Listing struct {
	Secrets []Row `json:"secrets"`
}

// value: a secret removed, and the machines whose grant ended with it.
type Removed struct {
	Name  string   `json:"name"`
	Ended []string `json:"ended"`
}

type Granted struct {
	Secret string `json:"secret"`
	To     string `json:"to"`
}

type Revoked struct {
	Secret string `json:"secret"`
	From   string `json:"from"`
}

// value: one secret as the book keeps it: its name, its kind, when it was kept, and the machines it is granted to.
// Its value is kept in this Mac's keychain, never here.
type Entry struct {
	Name    string   `json:"name"`
	Kind    string   `json:"kind"`
	Added   string   `json:"added"`
	Granted []string `json:"granted"`
}

// value: the book of the vault as the memory keeps it, one document: every secret by its name, in the order kept.
type BookDocument struct {
	Secrets []Entry `json:"secrets"`
}

var entry = schema.Object("a secret", "One secret this Mac keeps, by its name.", func(e *Entry, f *schema.Fields) {
	schema.Required(f, "name", &e.Name, schema.String(schema.Pattern(`^[a-z][a-z0-9-]{0,62}$`, "small letters, digits and dashes")), "the name the secret is kept under", schema.Label)
	schema.Required(f, "kind", &e.Kind, schema.String(schema.Pattern(`^(password|token|key)$`, "password, token or key")), "what it is", schema.Label)
	schema.Required(f, "added", &e.Added, schema.String(schema.NonEmpty()), "when it was kept, in UTC", schema.Label)
	schema.Required(f, "granted", &e.Granted, schema.List(schema.String(schema.NonEmpty()), schema.Unique()), "the machines of this Mac it is granted to", schema.Label)
})

var BookOf = schema.Document[BookDocument]{
	Kind:    "vault-book",
	Address: "core/engine/vault/README.md",
	Root: schema.Object("a vault book", "The secrets this Mac keeps, and the machines each is granted to.", func(b *BookDocument, f *schema.Fields) {
		schema.Required(f, "secrets", &b.Secrets, schema.List(entry), "the secrets, in the order they were kept", schema.Label)
	}),
}

var (
	BadName = failure.Mode{
		Code:   "vault.bad-name",
		Type:   failure.Refused,
		When:   "a secret is named with small letters, digits and dashes, a letter first, 63 at most",
		Repair: "name the secret again, as `deploy-token`",
	}
	BadKind = failure.Mode{
		Code:   "vault.bad-kind",
		Type:   failure.Refused,
		When:   "a secret is a password, a token or a key",
		Repair: "say --kind password, --kind token or --kind key, or leave it out for a token",
	}
	Duplicate = failure.Mode{
		Code:   "vault.duplicate",
		Type:   failure.Refused,
		When:   "the vault already keeps a secret of that name",
		Repair: "remove the secret of that name first, or keep this one under another name",
	}
	Unknown = failure.Mode{
		Code:   "vault.unknown",
		Type:   failure.NotFound,
		When:   "the vault keeps no secret of that name",
		Repair: "run `spwn vault list` to read the name of each secret",
	}
	Blank = failure.Mode{
		Code:   "vault.blank",
		Type:   failure.Refused,
		When:   "nothing was typed, so nothing was kept",
		Repair: "add it again and type its value in the field this Mac shows",
	}
	NoField = failure.Mode{
		Code:   "vault.no-field",
		Type:   failure.Failed,
		When:   "this Mac could not show the field a value is typed in, so nothing was kept",
		Repair: "add it from a build of Spwn that shows the field at this Mac",
	}
	NoSignIn = failure.Mode{
		Code:   "vault.no-sign-in",
		Type:   failure.Failed,
		When:   "this Mac holds no sign-in to that service that Spwn can read, so nothing was kept",
		Repair: "sign this Mac in to the service, or add the secret by typing it",
	}
	NoKeychain = failure.Mode{
		Code:   "vault.no-keychain",
		Type:   failure.Failed,
		When:   "this Mac's keychain could not keep or give the value, so nothing changed",
		Repair: "unlock this Mac's login keychain, then ask again, from a build of Spwn that reaches it",
	}
	UnknownMachine = failure.Mode{
		Code:   "vault.unknown-machine",
		Type:   failure.NotFound,
		When:   "this Mac runs no machine of that name, and a secret of this Mac goes to its own machines alone",
		Repair: "run `spwn machines list` to read the name of each machine of this Mac",
	}
	AlreadyGranted = failure.Mode{
		Code:   "vault.already-granted",
		Type:   failure.Refused,
		When:   "the machine already has the use of that secret",
		Repair: "nothing to do: run `spwn vault list` to read every grant",
	}
	NotGranted = failure.Mode{
		Code:   "vault.not-granted",
		Type:   failure.Refused,
		When:   "the machine was not given the use of that secret, so nothing reaches it",
		Repair: "give it with `spwn vault grant <secret> --to <machine>`, asked at this Mac",
	}
	PresenceRefused = failure.Mode{
		Code:   "vault.presence-refused",
		Type:   failure.Refused,
		When:   "you declined at this Mac, so the machine was not given the secret",
		Repair: "grant it again and accept at this Mac",
	}
	NoPresence = failure.Mode{
		Code:   "vault.no-presence",
		Type:   failure.Failed,
		When:   "this Mac could not ask you to accept, so the machine was not given the secret",
		Repair: "grant it again at this Mac, where it can ask you",
	}
	Far = failure.Mode{
		Code:   "vault.far",
		Type:   failure.Refused,
		When:   "a secret is given to a machine of this Mac alone, and was asked for from another device",
		Repair: "ask for it from the machine of this Mac it is granted to",
	}
)

var List = call.Declaration[ListInput, Listing]{
	Name:    "vault.list",
	Summary: "List the secrets this Mac keeps, by name and kind, and the machines each is granted to; never a value.",
	Example: "vault list",
	Here:    true,
}

var Add = call.Declaration[AddInput, Row]{
	Name:    "vault.add",
	Summary: "Keep a secret in this Mac's vault: its value is typed in a field this Mac shows, or taken from its own sign-in.",
	Example: "vault add deploy-token --kind token",
	Errors:  []failure.Mode{BadName, BadKind, Duplicate, Blank, NoField, NoSignIn, NoKeychain},
	Here:    true,
}

var Remove = call.Declaration[RemoveInput, Removed]{
	Name:    "vault.remove",
	Summary: "Remove a secret from the vault, with every grant made from it.",
	Example: "vault remove deploy-token --yes",
	Errors:  []failure.Mode{Unknown, NoKeychain},
	Here:    true,
	Confirm: func(in RemoveInput) confirmation.Action {
		return confirmation.Action{Consequence: "the secret " + in.Secret + ", kept nowhere else, and every grant made from it"}
	},
}

var Grant = call.Declaration[GrantInput, Granted]{
	Name:    "vault.grant",
	Summary: "Give one of this Mac's machines the use of a secret, until revoked; you are asked at this Mac every time.",
	Example: "vault grant deploy-token --to build",
	Errors:  []failure.Mode{Unknown, UnknownMachine, AlreadyGranted, PresenceRefused, NoPresence},
	Here:    true,
}

var Revoke = call.Declaration[RevokeInput, Revoked]{
	Name:    "vault.revoke",
	Summary: "End a machine's use of a secret; the secret stays in the vault.",
	Example: "vault revoke deploy-token --from build --yes",
	Errors:  []failure.Mode{Unknown, NotGranted},
	Here:    true,
	Confirm: func(in RevokeInput) confirmation.Action {
		return confirmation.Action{Consequence: "the use of " + in.Secret + " by " + in.From + ", until it is granted again"}
	},
}
