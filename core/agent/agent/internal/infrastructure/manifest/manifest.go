package manifest

import (
	"go.yaml.in/yaml/v3"

	"spwn.sh/core/agent/agent/internal/domain"
)

// value: an agent's `agent.yaml`, read and written as YAML.
type YAML struct{}

func (YAML) Read(data []byte) (domain.Said, error) {
	var said domain.Said
	if err := yaml.Unmarshal(data, &said); err != nil {
		return domain.Said{}, err
	}
	return said, nil
}

func (YAML) Bytes(said domain.Said) []byte {
	data, _ := yaml.Marshal(said)
	return data
}
