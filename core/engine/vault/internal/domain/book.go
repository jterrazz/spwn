package domain

import (
	"regexp"
	"slices"

	"spwn.sh/core/engine/vault/contract"
)

var name = regexp.MustCompile(`^[a-z][a-z0-9-]{0,62}$`)

// value: the kinds a secret may be, and the one a secret is when none is said.
var (
	kinds       = []string{"password", "token", "key"}
	DefaultKind = "token"
)

func Named(secret string) error {
	if !name.MatchString(secret) {
		return contract.BadName.Of(secret)
	}
	return nil
}

func Kind(kind string) (string, error) {
	switch {
	case kind == "":
		return DefaultKind, nil
	case slices.Contains(kinds, kind):
		return kind, nil
	}
	return "", contract.BadKind.Of(kind)
}

// value: the item of the keychain a secret's value is kept under: the vault's own name for it, never another tool's.
func Item(secret string) string { return "vault." + secret }

// value: the name a value is held under once opened, which it prints as in place of what it holds.
func Held(secret string) string { return "vault:" + secret }

// value: the book of the vault: the secrets in the order kept, each with the machines it is granted to.
type Book struct {
	Secrets []contract.Entry
}

func FromDocument(document contract.BookDocument) Book {
	return Book{Secrets: slices.Clone(document.Secrets)}
}

func (b Book) Document() contract.BookDocument {
	secrets := make([]contract.Entry, 0, len(b.Secrets))
	for _, entry := range b.Secrets {
		entry.Granted = slices.Clone(entry.Granted)
		if entry.Granted == nil {
			entry.Granted = []string{}
		}
		secrets = append(secrets, entry)
	}
	return contract.BookDocument{Secrets: secrets}
}

func (b Book) Find(secret string) (contract.Entry, bool) {
	at := slices.IndexFunc(b.Secrets, func(entry contract.Entry) bool { return entry.Name == secret })
	if at < 0 {
		return contract.Entry{}, false
	}
	return b.Secrets[at], true
}

func (b Book) Keep(entry contract.Entry) (Book, error) {
	if _, kept := b.Find(entry.Name); kept {
		return b, contract.Duplicate.Of(entry.Name)
	}
	entry.Granted = []string{}
	return Book{Secrets: append(slices.Clone(b.Secrets), entry)}, nil
}

func (b Book) Remove(secret string) (Book, contract.Entry, error) {
	entry, kept := b.Find(secret)
	if !kept {
		return b, contract.Entry{}, contract.Unknown.Of(secret)
	}
	return Book{Secrets: slices.DeleteFunc(slices.Clone(b.Secrets), func(e contract.Entry) bool { return e.Name == secret })}, entry, nil
}

// invariant: a grant names a secret the vault keeps and a machine of this Mac, once; the machines are kept sorted.
func (b Book) Grant(secret, machine string) (Book, error) {
	return b.change(secret, func(entry *contract.Entry) error {
		if slices.Contains(entry.Granted, machine) {
			return contract.AlreadyGranted.Of(secret + " to " + machine)
		}
		entry.Granted = append(slices.Clone(entry.Granted), machine)
		slices.Sort(entry.Granted)
		return nil
	})
}

func (b Book) Revoke(secret, machine string) (Book, error) {
	return b.change(secret, func(entry *contract.Entry) error {
		if !slices.Contains(entry.Granted, machine) {
			return contract.NotGranted.Of(secret + " to " + machine)
		}
		entry.Granted = slices.DeleteFunc(slices.Clone(entry.Granted), func(m string) bool { return m == machine })
		return nil
	})
}

// invariant: a secret reaches a machine only while the book grants it there.
func (b Book) Grants(secret, machine string) error {
	entry, kept := b.Find(secret)
	switch {
	case !kept:
		return contract.Unknown.Of(secret)
	case !slices.Contains(entry.Granted, machine):
		return contract.NotGranted.Of(secret + " to " + machine)
	}
	return nil
}

func (b Book) change(secret string, edit func(entry *contract.Entry) error) (Book, error) {
	at := slices.IndexFunc(b.Secrets, func(entry contract.Entry) bool { return entry.Name == secret })
	if at < 0 {
		return b, contract.Unknown.Of(secret)
	}
	secrets := slices.Clone(b.Secrets)
	if err := edit(&secrets[at]); err != nil {
		return b, err
	}
	return Book{Secrets: secrets}, nil
}
