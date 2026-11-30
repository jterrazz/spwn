package gateway

import "spwn.sh/core/agent/skill/internal/domain"

// value: how a skill's file is read and written, by the one adapter that speaks its language.
type Manifests interface {
	Read(data []byte) (domain.Said, error)
	Bytes(said domain.Said) []byte
}
