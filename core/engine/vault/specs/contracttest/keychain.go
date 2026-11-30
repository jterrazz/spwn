package contracttest

import (
	"bytes"
	"context"
	"math/rand/v2"
	"testing"

	"spwn.sh/core/engine/vault"
	"spwn.sh/core/kernel/secret"
)

// value: the services of the items the program never reaches, the released Spwn's among them: what another program
// of this Mac keeps in the same keychain.
func Others() []string { return []string{"station", "sh.spwn", "Spwn", "sh.spwn.next.other"} }

// value: the keychain as a proof reaches it beside the vault: the items it lays for other programs, read back, and the
// lock it closes.
type Ground interface {
	Lay(t *testing.T, service, item string, value []byte)
	Holds(t *testing.T, service, item string) ([]byte, bool)
	Lock(t *testing.T)
	Unlock(t *testing.T)
}

// value: values of every byte the vault may be handed: words, spaces, a newline, quotes, a NUL, letters of any script,
// and a long run of random bytes.
func values() [][]byte {
	r := rand.New(rand.NewPCG(13, 2))
	long := make([]byte, 1500)
	for i := range long {
		long[i] = byte(r.IntN(256))
	}
	return [][]byte{[]byte("a"), []byte("with a space"), []byte("one\nline\nmore\n"), []byte(`a "quote" and a 'quote' and a \`), {0, 1, 2, 0}, []byte("clé ключ 鍵"), long}
}

// invariant: every adapter of the vault's keychain passes this suite, the fake included: a value of any byte is kept and
// opened whole, kept again replaced, dropped, and forgotten with every item of the program's service; an item of
// another service, the released Spwn's included, is never read, written nor taken; and a locked keychain refuses to
// keep or open, never answering an empty item, yet lets the program's own items go, as macOS does.
func Keychain(t *testing.T, open func(t *testing.T) (vault.Keychain, Ground)) {
	ctx := context.Background()
	laid := func(t *testing.T, ground Ground) {
		for _, service := range Others() {
			ground.Lay(t, service, "vault.deploy-token", []byte("kept by "+service))
		}
	}
	untouched := func(t *testing.T, ground Ground) {
		t.Helper()
		for _, service := range Others() {
			if held, found := ground.Holds(t, service, "vault.deploy-token"); !found || string(held) != "kept by "+service {
				t.Errorf("the item of %s was reached: %q, %v", service, held, found)
			}
		}
	}

	t.Run("a value of any byte is kept and opened whole", func(t *testing.T) {
		keys, ground := open(t)
		laid(t, ground)
		for i, plain := range values() {
			item := "vault.value-" + string(rune('a'+i))
			if err := keys.Keep(ctx, item, secret.Hold(item, plain)); err != nil {
				t.Fatalf("%d: %v", i, err)
			}
			opened, err := keys.Open(ctx, item)
			if err != nil || !bytes.Equal(opened.Reveal(), plain) {
				t.Errorf("%d: opened %d bytes, %v; want %d", i, len(opened.Reveal()), err, len(plain))
			}
		}
		untouched(t, ground)
	})
	t.Run("a value kept again replaces the one kept", func(t *testing.T) {
		keys, _ := open(t)
		for _, plain := range []string{"first", "second"} {
			if err := keys.Keep(ctx, "vault.deploy-token", secret.Hold("x", []byte(plain))); err != nil {
				t.Fatal(err)
			}
		}
		if opened, err := keys.Open(ctx, "vault.deploy-token"); err != nil || string(opened.Reveal()) != "second" {
			t.Errorf("got %q, %v", opened.Reveal(), err)
		}
	})
	t.Run("an item never kept, or dropped, is not opened, and dropping it again is no error", func(t *testing.T) {
		keys, ground := open(t)
		laid(t, ground)
		if _, err := keys.Open(ctx, "vault.deploy-token"); err == nil {
			t.Error("an item of another service was opened as the program's")
		}
		if err := keys.Keep(ctx, "vault.deploy-token", secret.Hold("x", []byte("mine"))); err != nil {
			t.Fatal(err)
		}
		for range 2 {
			if err := keys.Drop(ctx, "vault.deploy-token"); err != nil {
				t.Fatal(err)
			}
		}
		if opened, err := keys.Open(ctx, "vault.deploy-token"); err == nil {
			t.Errorf("a dropped item opened as %d bytes", len(opened.Reveal()))
		}
		untouched(t, ground)
	})
	t.Run("forgetting takes every item of the program's service, says how many, and no item of another", func(t *testing.T) {
		keys, ground := open(t)
		laid(t, ground)
		for _, item := range []string{"vault.deploy-token", "vault.npm", "vault.key"} {
			if err := keys.Keep(ctx, item, secret.Hold(item, []byte("v"))); err != nil {
				t.Fatal(err)
			}
		}
		if forgotten, err := keys.Forget(ctx); err != nil || forgotten != 3 {
			t.Errorf("forgot %d, %v; want 3", forgotten, err)
		}
		if forgotten, err := keys.Forget(ctx); err != nil || forgotten != 0 {
			t.Errorf("forgot %d again, %v; want 0", forgotten, err)
		}
		if _, err := keys.Open(ctx, "vault.npm"); err == nil {
			t.Error("an item forgotten opened")
		}
		untouched(t, ground)
	})
	t.Run("a locked keychain keeps and opens nothing, answers no empty item, and changes nothing it holds", func(t *testing.T) {
		keys, ground := open(t)
		laid(t, ground)
		if err := keys.Keep(ctx, "vault.deploy-token", secret.Hold("x", []byte("mine"))); err != nil {
			t.Fatal(err)
		}
		ground.Lock(t)
		if err := keys.Keep(ctx, "vault.npm", secret.Hold("x", []byte("v"))); err == nil {
			t.Error("a locked keychain kept a value")
		}
		if opened, err := keys.Open(ctx, "vault.deploy-token"); err == nil {
			t.Errorf("a locked keychain opened %d bytes", len(opened.Reveal()))
		}
		ground.Unlock(t)
		if opened, err := keys.Open(ctx, "vault.deploy-token"); err != nil || string(opened.Reveal()) != "mine" {
			t.Errorf("unlocked, the item kept reads %q, %v", opened.Reveal(), err)
		}
		if _, err := keys.Open(ctx, "vault.npm"); err == nil {
			t.Error("unlocked, the value a locked keychain refused is there")
		}
		untouched(t, ground)
	})
	t.Run("a locked keychain still lets the program's items go, as macOS deletes from one, and no other", func(t *testing.T) {
		keys, ground := open(t)
		laid(t, ground)
		for _, item := range []string{"vault.deploy-token", "vault.npm"} {
			if err := keys.Keep(ctx, item, secret.Hold(item, []byte("v"))); err != nil {
				t.Fatal(err)
			}
		}
		ground.Lock(t)
		if err := keys.Drop(ctx, "vault.deploy-token"); err != nil {
			t.Errorf("a locked keychain kept an item dropped: %v", err)
		}
		if forgotten, err := keys.Forget(ctx); err != nil || forgotten != 1 {
			t.Errorf("a locked keychain forgot %d, %v; want 1", forgotten, err)
		}
		ground.Unlock(t)
		for _, item := range []string{"vault.deploy-token", "vault.npm"} {
			if _, err := keys.Open(ctx, item); err == nil {
				t.Errorf("%s is still there", item)
			}
		}
		untouched(t, ground)
	})
}
