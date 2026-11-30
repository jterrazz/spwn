package vault

import (
	"context"
	"path/filepath"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/engine/vault/contract"
	"spwn.sh/core/engine/vault/internal/application"
	"spwn.sh/core/engine/vault/internal/application/gateway"
	"spwn.sh/core/engine/vault/internal/infrastructure/absent"
	"spwn.sh/core/engine/vault/internal/infrastructure/keychain"
	"spwn.sh/core/engine/vault/internal/infrastructure/presence"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/record"
	"spwn.sh/core/kernel/secret"
)

// value: the doors of the vault to this Mac, as whoever composes it hands them: the keychain that keeps each value,
// the field a value is typed in, this Mac's own sign-in to each service, and the sheet that asks its owner.
type (
	Keychain = gateway.Keychain
	Field    = gateway.Field
	SignIns  = gateway.SignIns
	Presence = gateway.Presence
	Clock    = gateway.Clock
	Answer   = gateway.Answer
)

const (
	Accepted = gateway.Accepted
	Declined = gateway.Declined
	Absent   = gateway.Absent
)

// value: the keychain of this Mac in the file at path, a whole path, reached through the programs it is handed by
// `security` alone: the door of a proof, on a keychain it made for itself.
func KeychainFile(programs system.Runner, path string) Keychain {
	return keychain.File{Runner: programs, Path: path}
}

// value: the login keychain of the home the configuration names, as the engine opens it: the file macOS keeps it in,
// under that home.
func Login(programs system.Runner) func(home string) Keychain {
	return func(home string) Keychain {
		return keychain.File{Runner: programs, Path: filepath.Join(home, "Library", "Keychains", "login.keychain-db")}
	}
}

// value: the sheet of this Mac that asks its owner, Touch ID or the account's password, run through the programs it
// is handed.
func Sheet(programs system.Runner) Presence {
	return presence.Sheet{Runner: programs}
}

// value: the store of the book, which the engine hands the memory with every store a brick declares.
var Store = application.Store

// value: what the engine hands the vault: the shelf of its memory, its clock, the names of the machines of this Mac,
// and the doors to this Mac; a door left nil is the one of a Mac that reaches none.
type Given struct {
	Shelf    record.Shelf
	Clock    Clock
	Machines func(ctx context.Context) ([]string, error)
	Keychain Keychain
	Field    Field
	SignIns  SignIns
	Presence Presence
}

// value: the vault as the engine holds it: its calls, the delivery of a secret to a machine of this Mac, which the
// part that starts a machine asks, and the forgetting of every item it keeps in the keychain, which the uninstall
// asks, with how many went.
type Vault struct {
	Calls   []call.Handler
	Deliver func(ctx context.Context, machine, name string) (secret.Value, error)
	Forget  func(ctx context.Context) (int, error)
}

// invariant: the vault is composed whole with no door to this Mac: it then keeps no value, asks nobody, and gives no
// secret to any machine.
func Compose(given Given) Vault {
	vault := application.New(application.Vault{Book: application.OpenBook(given.Shelf), Clock: given.Clock, Machines: given.Machines, Keychain: given.Keychain, Field: given.Field, SignIns: given.SignIns, Presence: given.Presence})
	if vault.Keychain == nil {
		vault.Keychain = absent.Keychain{}
	}
	if vault.Field == nil {
		vault.Field = absent.Field{}
	}
	if vault.SignIns == nil {
		vault.SignIns = absent.SignIns{}
	}
	if vault.Presence == nil {
		vault.Presence = absent.Presence{}
	}
	return Vault{
		Calls: []call.Handler{
			call.Bind(contract.List, vault.List),
			call.BindPlan(contract.Add, vault.Add, vault.AddPlan),
			call.BindPlan(contract.Remove, vault.Remove, vault.RemovePlan),
			call.BindPlan(contract.Grant, vault.Grant, vault.GrantPlan),
			call.BindPlan(contract.Revoke, vault.Revoke, vault.RevokePlan),
		},
		Deliver: vault.Deliver,
		Forget:  vault.Forget,
	}
}
