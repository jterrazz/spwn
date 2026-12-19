package manifest

import (
	"go.yaml.in/yaml/v3"

	"spwn.sh/core/agent/sandbox/internal/domain"
)

// value: a sandbox's file, read and written as YAML.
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
