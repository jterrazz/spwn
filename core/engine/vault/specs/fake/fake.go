package fake

import (
	"context"
	"sync"

	"spwn.sh/core/engine/vault"
	"spwn.sh/core/engine/vault/contract"
	"spwn.sh/core/kernel/secret"
)

// value: a keychain held in memory; it keeps each item of the program's service as the bytes it was handed, beside the
// items other programs keep there under their own services, by service then item. A proof may lock it, and then it
// keeps and opens nothing yet still lets an item go, as macOS does with a locked keychain; or make it refuse every
// act, as a keychain the program cannot reach does.
type Keychain struct {
	mu       sync.Mutex
	items    map[string][]byte
	Others   map[string]map[string][]byte
	Locked   bool
	Refusing bool
}

func (k *Keychain) Forget(context.Context) (int, error) {
	k.mu.Lock()
	defer k.mu.Unlock()
	if k.Refusing {
		return 0, contract.NoKeychain.Of("a keychain out of reach")
	}
	forgotten := len(k.items)
	k.items = nil
	return forgotten, nil
}

func (k *Keychain) Keep(_ context.Context, item string, value secret.Value) error {
	k.mu.Lock()
	defer k.mu.Unlock()
	if k.Locked || k.Refusing {
		return contract.NoKeychain.Of("a locked keychain")
	}
	if k.items == nil {
		k.items = map[string][]byte{}
	}
	k.items[item] = value.Reveal()
	return nil
}

func (k *Keychain) Open(_ context.Context, item string) (secret.Value, error) {
	k.mu.Lock()
	defer k.mu.Unlock()
	if k.Locked || k.Refusing {
		return secret.Value{}, contract.NoKeychain.Of("a locked keychain")
	}
	plain, kept := k.items[item]
	if !kept {
		return secret.Value{}, contract.NoKeychain.Of(item)
	}
	return secret.Hold(item, plain), nil
}

func (k *Keychain) Drop(_ context.Context, item string) error {
	k.mu.Lock()
	defer k.mu.Unlock()
	if k.Refusing {
		return contract.NoKeychain.Of("a keychain out of reach")
	}
	delete(k.items, item)
	return nil
}

// value: the items the keychain holds, by name, for a proof to read what was kept.
func (k *Keychain) Items() []string {
	k.mu.Lock()
	defer k.mu.Unlock()
	names := make([]string, 0, len(k.items))
	for name := range k.items {
		names = append(names, name)
	}
	return names
}

// value: a field into which the owner types what a proof says, and the reasons it was shown with.
type Field struct {
	Typing  []byte
	Reasons []string
}

func (f *Field) Typed(_ context.Context, reason string) (secret.Value, error) {
	f.Reasons = append(f.Reasons, reason)
	return secret.Hold("typed", f.Typing), nil
}

// value: the sign-in of this Mac to each service, by its name.
type SignIns map[string][]byte

func (s SignIns) Token(_ context.Context, service string) (secret.Value, error) {
	plain, signed := s[service]
	if !signed {
		return secret.Value{}, contract.NoSignIn.Of(service)
	}
	return secret.Hold(service, plain), nil
}

// value: the owner at this Mac, who gives the answer a proof says, and whose every question is counted.
type Presence struct {
	Answer vault.Answer
	Asked  []string
}

func (p *Presence) Ask(_ context.Context, reason string) vault.Answer {
	p.Asked = append(p.Asked, reason)
	return p.Answer
}
