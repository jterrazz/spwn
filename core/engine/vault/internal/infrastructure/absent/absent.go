package absent

import (
	"context"

	"spwn.sh/core/engine/vault/contract"
	"spwn.sh/core/engine/vault/internal/application/gateway"
	"spwn.sh/core/kernel/secret"
)

// value: this Mac as a build that reaches no login keychain, shows no field and no sheet, and reads no sign-in sees
// it: it keeps no value, so it keeps no secret, and gives none. The real adapters are the acceptance cases of
// `specs/acceptance/vault/`, each waiting in `specs/acceptance/pending.txt`.
type Keychain struct{}

func (Keychain) Keep(context.Context, string, secret.Value) error {
	return contract.NoKeychain.Of("this Mac")
}

func (Keychain) Open(context.Context, string) (secret.Value, error) {
	return secret.Value{}, contract.NoKeychain.Of("this Mac")
}

func (Keychain) Drop(context.Context, string) error { return contract.NoKeychain.Of("this Mac") }

func (Keychain) Forget(context.Context) (int, error) { return 0, contract.NoKeychain.Of("this Mac") }

type Field struct{}

func (Field) Typed(context.Context, string) (secret.Value, error) {
	return secret.Value{}, contract.NoField.Of("this Mac")
}

type SignIns struct{}

func (SignIns) Token(_ context.Context, service string) (secret.Value, error) {
	return secret.Value{}, contract.NoSignIn.Of(service)
}

type Presence struct{}

func (Presence) Ask(context.Context, string) gateway.Answer { return gateway.Absent }
