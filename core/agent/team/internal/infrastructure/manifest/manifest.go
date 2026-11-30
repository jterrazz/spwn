package manifest

import (
	"go.yaml.in/yaml/v3"

	"spwn.sh/core/agent/team/internal/domain"
)

// value: a team's file, read as YAML.
type YAML struct{}

func (YAML) Read(data []byte) (domain.Said, error) {
	var said domain.Said
	if err := yaml.Unmarshal(data, &said); err != nil {
		return domain.Said{}, err
	}
	return said, nil
}
