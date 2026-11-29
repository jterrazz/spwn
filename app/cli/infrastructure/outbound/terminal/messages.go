package terminal

import (
	"go.yaml.in/yaml/v3"

	"spwn.sh/app/cli/application/gateway"
)

// value: the sentences the command line says by itself, read from its one list, `messages.yaml`, by their id.
func Messages(raw []byte) (map[string]gateway.Message, error) {
	var declared struct {
		Messages []struct {
			ID   string `yaml:"id"`
			Exit int    `yaml:"exit"`
			Says string `yaml:"says"`
		} `yaml:"messages"`
	}
	if err := yaml.Unmarshal(raw, &declared); err != nil {
		return nil, err
	}
	said := map[string]gateway.Message{}
	for _, m := range declared.Messages {
		said[m.ID] = gateway.Message{ID: m.ID, Says: m.Says, Exit: m.Exit}
	}
	return said, nil
}
