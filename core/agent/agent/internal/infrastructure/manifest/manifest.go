package manifest

import (
	"go.yaml.in/yaml/v3"

	"spwn.sh/core/agent/agent/internal/domain"
)

// value: an agent's file, read and written as YAML, which always says its kind.
type YAML struct{}

func (YAML) Read(data []byte) (domain.Said, error) {
	var said domain.Said
	if err := yaml.Unmarshal(data, &said); err != nil {
		return domain.Said{}, err
	}
	return said, nil
}

func (YAML) Bytes(said domain.Said) []byte {
	said.Kind = domain.Word
	data, _ := yaml.Marshal(said)
	return data
}
