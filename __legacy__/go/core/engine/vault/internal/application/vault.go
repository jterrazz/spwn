package application

import (
	"context"
	"encoding/json"
	"slices"
	"sync"
	"time"

	devices "spwn.sh/core/engine/device/contract"
	"spwn.sh/core/engine/vault/contract"
	"spwn.sh/core/engine/vault/internal/application/gateway"
	"spwn.sh/core/engine/vault/internal/domain"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/record"
	"spwn.sh/core/kernel/secret"
)

// value: the store of the book, one document under one key: the names, the kinds and the grants, never a value. Only
// the owner can type a secret or grant one again, so a reset never reaches it.
var Store = record.Declare("vault.book", record.Kept, contract.BookOf)

const key = "book"

func OpenBook(shelf record.Shelf) record.Book[contract.BookDocument] {
	return record.Open(Store, contract.BookOf, shelf)
}

type Vault struct {
	Book     record.Book[contract.BookDocument]
	Clock    gateway.Clock
	Keychain gateway.Keychain
	Field    gateway.Field
	SignIns  gateway.SignIns
	Presence gateway.Presence
	// value: the names of the machines of this Mac, the one fleet a secret of this Mac may reach.
	Machines func(ctx context.Context) ([]string, error)
	// invariant: one change of the vault at a time: a value is kept, the book read and written, with none between.
	changing *sync.Mutex
}

func New(vault Vault) Vault {
	vault.changing = &sync.Mutex{}
	return vault
}

func (v Vault) read(ctx context.Context) (domain.Book, error) {
	document, found, err := v.Book.Get(ctx, key)
	if err != nil || !found {
		return domain.Book{}, err
	}
	return domain.FromDocument(document), nil
}

type stored struct {
	Kind string `json:"kind"`
	contract.BookDocument
}

func (v Vault) write(ctx context.Context, book domain.Book) error {
	document, err := json.Marshal(stored{Kind: contract.BookOf.Kind, BookDocument: book.Document()})
	if err != nil {
		return err
	}
	return v.Book.Put(ctx, key, document)
}

// invariant: a machine renamed takes every grant of the book, each to the new name, so a machine that takes the old
// name later is granted nothing; a grant the new name already held is kept once. A book that names no grant of the
// machine is left as it is.
func Carried(from, to string) record.Move {
	return record.Move{Store: Store.Name, Row: func(kept string, document []byte) (string, []byte, bool, error) {
		var book stored
		if kept != key || json.Unmarshal(document, &book) != nil {
			return kept, document, false, nil
		}
		moved := false
		for i, entry := range book.Secrets {
			if !slices.Contains(entry.Granted, from) {
				continue
			}
			moved = true
			granted := slices.DeleteFunc(slices.Clone(entry.Granted), func(machine string) bool { return machine == from })
			if !slices.Contains(granted, to) {
				granted = append(granted, to)
			}
			book.Secrets[i].Granted = granted
		}
		if !moved {
			return kept, document, false, nil
		}
		next, err := json.Marshal(book)
		return kept, next, true, err
	}}
}

func rowOf(entry contract.Entry) contract.Row {
	granted := slices.Clone(entry.Granted)
	if granted == nil {
		granted = []string{}
	}
	return contract.Row{Name: entry.Name, Kind: entry.Kind, Granted: granted, Added: entry.Added}
}

func (v Vault) List(ctx context.Context, _ contract.ListInput) (contract.Listing, error) {
	book, err := v.read(ctx)
	if err != nil {
		return contract.Listing{}, err
	}
	rows := make([]contract.Row, 0, len(book.Secrets))
	for _, entry := range book.Secrets {
		rows = append(rows, rowOf(entry))
	}
	return contract.Listing{Secrets: rows}, nil
}

func (v Vault) adding(ctx context.Context, in contract.AddInput) (string, error) {
	if err := domain.Named(in.Name); err != nil {
		return "", err
	}
	kind, err := domain.Kind(in.Kind)
	if err != nil {
		return "", err
	}
	book, err := v.read(ctx)
	if err != nil {
		return "", err
	}
	if _, kept := book.Find(in.Name); kept {
		return "", contract.Duplicate.Of(in.Name)
	}
	return kind, nil
}

func (v Vault) AddPlan(ctx context.Context, in contract.AddInput) (call.Plan, error) {
	if _, err := v.adding(ctx, in); err != nil {
		return call.Plan{}, err
	}
	asked := "ask for the value of " + in.Name + " in a field this Mac shows"
	if in.FromSignIn != "" {
		asked = "read this Mac's own sign-in to " + in.FromSignIn
	}
	return call.Plan{Steps: []string{asked, "keep it in this Mac's keychain", "write " + in.Name + " in the book of the vault"}, Writes: []string{}}, nil
}

// invariant: a value is never an input of the call: it is typed at this Mac in the field it shows, or read from this
// Mac's own sign-in, then kept in the keychain before the book names it, so the book never names a secret it does not
// hold.
func (v Vault) Add(ctx context.Context, in contract.AddInput) (contract.Row, error) {
	v.changing.Lock()
	defer v.changing.Unlock()
	kind, err := v.adding(ctx, in)
	if err != nil {
		return contract.Row{}, err
	}
	var value secret.Value
	if in.FromSignIn != "" {
		value, err = v.SignIns.Token(ctx, in.FromSignIn)
	} else {
		value, err = v.Field.Typed(ctx, "the value of "+in.Name+", kept in this Mac's vault")
	}
	if err != nil {
		return contract.Row{}, err
	}
	if value.Empty() {
		return contract.Row{}, contract.Blank.Of(in.Name)
	}
	if err := v.Keychain.Keep(ctx, domain.Item(in.Name), value); err != nil {
		return contract.Row{}, contract.NoKeychain.Because(in.Name, err)
	}
	book, err := v.read(ctx)
	if err != nil {
		return contract.Row{}, err
	}
	entry := contract.Entry{Name: in.Name, Kind: kind, Added: v.Clock.Now().UTC().Truncate(time.Second).Format(time.RFC3339)}
	next, err := book.Keep(entry)
	if err != nil {
		return contract.Row{}, err
	}
	if err := v.write(ctx, next); err != nil {
		return contract.Row{}, err
	}
	kept, _ := next.Find(in.Name)
	return rowOf(kept), nil
}

func (v Vault) RemovePlan(ctx context.Context, in contract.RemoveInput) (call.Plan, error) {
	book, err := v.read(ctx)
	if err != nil {
		return call.Plan{}, err
	}
	entry, kept := book.Find(in.Secret)
	if !kept {
		return call.Plan{}, contract.Unknown.Of(in.Secret)
	}
	steps := []string{"remove the value of " + in.Secret + " from this Mac's keychain"}
	for _, machine := range entry.Granted {
		steps = append(steps, "end the use of "+in.Secret+" by "+machine)
	}
	return call.Plan{Steps: append(steps, "remove "+in.Secret+" from the book of the vault"), Writes: []string{}}, nil
}

// invariant: a removal takes the value from the keychain first, then every grant with the entry: a keychain that
// refuses leaves the vault as it was.
func (v Vault) Remove(ctx context.Context, in contract.RemoveInput) (contract.Removed, error) {
	v.changing.Lock()
	defer v.changing.Unlock()
	book, err := v.read(ctx)
	if err != nil {
		return contract.Removed{}, err
	}
	next, entry, err := book.Remove(in.Secret)
	if err != nil {
		return contract.Removed{}, err
	}
	if err := v.Keychain.Drop(ctx, domain.Item(in.Secret)); err != nil {
		return contract.Removed{}, contract.NoKeychain.Because(in.Secret, err)
	}
	if err := v.write(ctx, next); err != nil {
		return contract.Removed{}, err
	}
	ended := slices.Clone(entry.Granted)
	if ended == nil {
		ended = []string{}
	}
	return contract.Removed{Name: in.Secret, Ended: ended}, nil
}

func (v Vault) ownMachine(ctx context.Context, machine string) error {
	if v.Machines == nil {
		return contract.UnknownMachine.Of(machine)
	}
	names, err := v.Machines(ctx)
	if err != nil {
		return contract.UnknownMachine.Because(machine, err)
	}
	if !slices.Contains(names, machine) {
		return contract.UnknownMachine.Of(machine)
	}
	return nil
}

func (v Vault) granting(ctx context.Context, in contract.GrantInput) (domain.Book, error) {
	book, err := v.read(ctx)
	if err != nil {
		return domain.Book{}, err
	}
	if _, kept := book.Find(in.Secret); !kept {
		return domain.Book{}, contract.Unknown.Of(in.Secret)
	}
	if err := v.ownMachine(ctx, in.To); err != nil {
		return domain.Book{}, err
	}
	return book.Grant(in.Secret, in.To)
}

func (v Vault) GrantPlan(ctx context.Context, in contract.GrantInput) (call.Plan, error) {
	if _, err := v.granting(ctx, in); err != nil {
		return call.Plan{}, err
	}
	return call.Plan{Steps: []string{"ask you at this Mac to give " + in.To + " the use of " + in.Secret, "write the grant in the book of the vault"}, Writes: []string{}}, nil
}

// invariant: a machine is given the use of a secret only by the owner present at this Mac, asked every time, and only
// a machine of this Mac: a machine of another Mac is no machine of this fleet, so it is never granted one.
func (v Vault) Grant(ctx context.Context, in contract.GrantInput) (contract.Granted, error) {
	v.changing.Lock()
	defer v.changing.Unlock()
	next, err := v.granting(ctx, in)
	if err != nil {
		return contract.Granted{}, err
	}
	switch v.Presence.Ask(ctx, "give "+in.To+" the use of the secret "+in.Secret) {
	case gateway.Accepted:
	case gateway.Declined:
		return contract.Granted{}, contract.PresenceRefused.Of(in.Secret + " to " + in.To)
	default:
		return contract.Granted{}, contract.NoPresence.Of(in.Secret + " to " + in.To)
	}
	if err := v.write(ctx, next); err != nil {
		return contract.Granted{}, err
	}
	return contract.Granted{Secret: in.Secret, To: in.To}, nil
}

func (v Vault) RevokePlan(ctx context.Context, in contract.RevokeInput) (call.Plan, error) {
	book, err := v.read(ctx)
	if err != nil {
		return call.Plan{}, err
	}
	if _, err := book.Revoke(in.Secret, in.From); err != nil {
		return call.Plan{}, err
	}
	return call.Plan{Steps: []string{"end the use of " + in.Secret + " by " + in.From + " in the book of the vault"}, Writes: []string{}}, nil
}

// invariant: a revoked grant stops the next delivery: the book is read again at every delivery, never held.
func (v Vault) Revoke(ctx context.Context, in contract.RevokeInput) (contract.Revoked, error) {
	v.changing.Lock()
	defer v.changing.Unlock()
	book, err := v.read(ctx)
	if err != nil {
		return contract.Revoked{}, err
	}
	next, err := book.Revoke(in.Secret, in.From)
	if err != nil {
		return contract.Revoked{}, err
	}
	if err := v.write(ctx, next); err != nil {
		return contract.Revoked{}, err
	}
	return contract.Revoked{Secret: in.Secret, From: in.From}, nil
}

// invariant: forgetting takes every item of the program's service from the keychain, in one change of the vault, and
// says how many went; the book is left, since it lies in the memory the uninstall takes away. It is asked by this
// Mac's own engine alone: asked through the link, it is refused before the keychain is reached.
func (v Vault) Forget(ctx context.Context) (int, error) {
	if line, asked := devices.PresentedBy(ctx); asked || line != "" {
		return 0, contract.Far.Of("the items of Spwn")
	}
	v.changing.Lock()
	defer v.changing.Unlock()
	forgotten, err := v.Keychain.Forget(ctx)
	if err != nil {
		return 0, contract.NoKeychain.Because("the items of Spwn", err)
	}
	return forgotten, nil
}

// invariant: a secret is delivered to a machine of this Mac alone, asked by this Mac's own engine, and only while the
// book grants it there: a delivery asked through the link, by any device, is refused before the book is read; a
// machine no longer of this Mac, or whose grant was revoked, receives nothing. The value is opened from the keychain
// at each delivery and handed as a value, which prints as its name alone.
func (v Vault) Deliver(ctx context.Context, machine, name string) (secret.Value, error) {
	if line, asked := devices.PresentedBy(ctx); asked || line != "" {
		return secret.Value{}, contract.Far.Of(name + " to " + machine)
	}
	if err := v.ownMachine(ctx, machine); err != nil {
		return secret.Value{}, err
	}
	book, err := v.read(ctx)
	if err != nil {
		return secret.Value{}, err
	}
	if err := book.Grants(name, machine); err != nil {
		return secret.Value{}, err
	}
	value, err := v.Keychain.Open(ctx, domain.Item(name))
	if err != nil {
		return secret.Value{}, contract.NoKeychain.Because(name, err)
	}
	return secret.Hold(domain.Held(name), value.Reveal()), nil
}
