package absent

import (
	"context"

	"spwn.sh/core/engine/device/contract"
	"spwn.sh/core/engine/device/internal/application/gateway"
	"spwn.sh/core/engine/device/internal/domain"
)

// value: this Mac as a build that reaches no Secure Enclave, no login keychain and no sheet to ask its owner sees
// it: it holds no device key, so it seals nothing, keeps no head, and lets no device in. The real adapters are the
// acceptance cases of `specs/acceptance/device/`, each waiting in `specs/acceptance/pending.txt`.
type Key struct{}

func (Key) Public(context.Context) (string, error) { return "", contract.NoKey.Of("this Mac") }

func (Key) Sign(context.Context, []byte) ([]byte, error) { return nil, contract.NoKey.Of("this Mac") }

type Presence struct{}

func (Presence) Ask(context.Context, string) gateway.Answer { return gateway.Absent }

type Anchor struct{}

func (Anchor) Read(context.Context) (domain.Head, bool, error) { return domain.Head{}, false, nil }

func (Anchor) Write(context.Context, domain.Head) error { return contract.NoKey.Of("the keychain") }
