package keychain

import (
	"bytes"
	"context"
	"encoding/base64"
	"errors"
	"regexp"
	"strconv"
	"strings"

	"spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/configuration"
	"spwn.sh/core/kernel/secret"
)

// value: the one `security` of macOS, by its absolute path, never one found on a PATH.
const security = "/usr/bin/security"

// value: the service every item of the program is kept under, and no other.
const Service = configuration.Keychain

// value: the exit `security` ends with when no item answers what it was asked.
const notFound = 44

// value: the longest line `security -i` reads whole, its newline included, as macOS 26 was measured to read it
// (4097 bytes read whole, 4098 split in two commands); a longer line is never written.
const longest = 4096

// value: the most items one forgetting takes, so a keychain that never says it is empty still ends the loop.
const most = 4096

// value: the letters of an item's name, which a line of `security -i` reads as one word.
var itemName = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9._-]*$`)

// value: the keychain of this Mac in one file, reached through the one door by `security` alone, with an empty
// environment, every item under the program's own service.
type File struct {
	Runner contract.Runner
	Path   string
}

// invariant: a value is told to `security` on its standard input, in its interactive mode, never in its arguments,
// where any process of this Mac reads them. It is kept as the base64 of its bytes, so a value of any byte, a newline
// or a quote included, is one word of the line and is read back whole; a line past what `security` reads whole is
// never written, since it would act on its first part. The value is read back once kept, so a line `security` took and
// did not act on is no keep.
func (f File) Keep(ctx context.Context, item string, value secret.Value) error {
	if err := f.sound(item); err != nil {
		return err
	}
	plain := value.Reveal()
	if len(plain) == 0 {
		return errors.New("the keychain keeps no blank value")
	}
	told := base64.StdEncoding.EncodeToString(plain)
	line := "add-generic-password -U -s " + Service + " -a " + item + " -l " + item + " -w " + told + " " + quoted(f.Path) + "\n"
	if len(line) > longest {
		room := (longest - (len(line) - len(told))) / 4 * 3
		return errors.New("the value of " + item + " is too long for the keychain: " + strconv.Itoa(len(plain)) + " bytes, past the " + strconv.Itoa(room) + " that one line of security holds here")
	}
	ran, err := f.Runner.Run(ctx, contract.Command{Program: security, Args: []string{"-i"}, Env: []string{}, Most: 64 << 10, Input: secret.Hold(item, []byte(line))})
	if err != nil {
		return errors.New(screened(err.Error(), plain, told))
	}
	if ran.Exit != 0 || strings.TrimSpace(ran.Errors) != "" {
		return refused("keep", item, ran, plain, told)
	}
	kept, err := f.Open(ctx, item)
	if err != nil {
		return err
	}
	if !bytes.Equal(kept.Reveal(), plain) {
		return errors.New("the keychain did not keep " + item)
	}
	return nil
}

// invariant: the value is read from the output of `security`, never from its errors, and nothing of that output is
// ever said: an item that is not the base64 of a value says so with its name alone.
func (f File) Open(ctx context.Context, item string) (secret.Value, error) {
	if err := f.sound(item); err != nil {
		return secret.Value{}, err
	}
	ran, err := f.Runner.Run(ctx, contract.Command{Program: security, Args: []string{"find-generic-password", "-s", Service, "-a", item, "-w", f.Path}, Env: []string{}, Most: 1 << 20})
	switch {
	case err != nil:
		return secret.Value{}, errors.New(secret.Kept(err.Error()))
	case ran.Exit == notFound:
		return secret.Value{}, errors.New("the keychain holds no " + item)
	case ran.Exit != 0:
		return secret.Value{}, refused("open", item, contract.Ran{Errors: ran.Errors, Exit: ran.Exit}, nil, "")
	}
	plain, err := base64.StdEncoding.Strict().DecodeString(strings.TrimSuffix(ran.Output, "\n"))
	if err != nil || len(plain) == 0 {
		return secret.Value{}, errors.New("the item " + item + " of the keychain was not kept by the vault")
	}
	return secret.Hold(item, plain), nil
}

// invariant: an item already gone is dropped.
func (f File) Drop(ctx context.Context, item string) error {
	if err := f.sound(item); err != nil {
		return err
	}
	ran, err := f.Runner.Run(ctx, contract.Command{Program: security, Args: []string{"delete-generic-password", "-s", Service, "-a", item, f.Path}, Env: []string{}, Most: 64 << 10})
	switch {
	case err != nil:
		return errors.New(secret.Kept(err.Error()))
	case ran.Exit == notFound:
		return nil
	case ran.Exit != 0:
		return refused("drop", item, contract.Ran{Errors: ran.Errors, Exit: ran.Exit}, nil, "")
	}
	return nil
}

// invariant: each item of the program's service is deleted, one at a time, until `security` finds none; an item of
// another service is never named, so never reached.
func (f File) Forget(ctx context.Context) (int, error) {
	if err := f.sound(Service); err != nil {
		return 0, err
	}
	for forgotten := 0; forgotten < most; forgotten++ {
		ran, err := f.Runner.Run(ctx, contract.Command{Program: security, Args: []string{"delete-generic-password", "-s", Service, f.Path}, Env: []string{}, Most: 64 << 10})
		switch {
		case err != nil:
			return forgotten, errors.New(secret.Kept(err.Error()))
		case ran.Exit == notFound:
			return forgotten, nil
		case ran.Exit != 0:
			return forgotten, refused("forget", Service, contract.Ran{Errors: ran.Errors, Exit: ran.Exit}, nil, "")
		}
	}
	return most, errors.New("the keychain still holds items of " + Service + " after " + strconv.Itoa(most))
}

// invariant: the keychain is one file named by its whole path, which holds no quote and no backslash, since the line
// told to `security -i` wraps it in quotes and how that tool reads an escape inside them is not proved; and an item is
// one word, so no line and no argument reaches another keychain of this Mac or reads as an option.
func (f File) sound(item string) error {
	if !strings.HasPrefix(f.Path, "/") || strings.ContainsAny(f.Path, "\n\r\x00\"\\") {
		return errors.New("the keychain is no whole path")
	}
	if !itemName.MatchString(item) {
		return errors.New("the item " + strconv.Quote(secret.Kept(item)) + " is no name of the keychain")
	}
	return nil
}

func quoted(path string) string {
	return `"` + path + `"`
}

// invariant: what `security` said of a refusal is said only once the value, in clear and as it was told, is taken out
// of it, then screened: a tool that writes back the line it was given, or a part of it, still says no secret.
func refused(act, item string, ran contract.Ran, plain []byte, told string) error {
	said := screened(strings.TrimSpace(ran.Errors), plain, told)
	if said == "" {
		said = "no word"
	}
	return errors.New("the keychain refused to " + act + " " + item + " (exit " + strconv.Itoa(ran.Exit) + "): " + said)
}

// invariant: a tool that split the line it was told says the value in pieces, so when the value was told, every
// word of what it said that is a piece of the value as told, or of the value in clear, is withheld with it.
func screened(said string, plain []byte, told string) string {
	if told != "" {
		said = strings.ReplaceAll(said, told, secret.Marker)
	}
	if len(plain) > 0 {
		said = strings.ReplaceAll(said, string(plain), secret.Marker)
	}
	if told != "" || len(plain) > 0 {
		words := strings.FieldsFunc(said, func(r rune) bool { return strings.ContainsRune(" \t\r\n\"'`:,;()<>[]{}", r) })
		for _, word := range words {
			if len(word) >= 4 && (strings.Contains(told, word) || bytes.Contains(plain, []byte(word))) {
				said = strings.ReplaceAll(said, word, secret.Marker)
			}
		}
	}
	return secret.Kept(said)
}
