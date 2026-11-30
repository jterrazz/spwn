package gateway

import "spwn.sh/core/agent/agent/internal/domain"

// value: how an agent's `agent.yaml` is read and written, by the one adapter that speaks its language.
type Manifests interface {
	Read(data []byte) (domain.Said, error)
	Bytes(said domain.Said) []byte
}
