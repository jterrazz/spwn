package gateway

import "spwn.sh/core/agent/team/internal/domain"

// value: how a team's file is read, by the one adapter that speaks its language.
type Manifests interface {
	Read(data []byte) (domain.Said, error)
}
