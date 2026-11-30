package manifest

import (
	"go.yaml.in/yaml/v3"

	"spwn.sh/core/os/workflow/internal/domain"
)

// value: a workflow's file, read as YAML.
func Read(data []byte) (domain.Said, error) {
	var said domain.Said
	if err := yaml.Unmarshal(data, &said); err != nil {
		return domain.Said{}, err
	}
	return said, nil
}
