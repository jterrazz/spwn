package terminal

import (
	"go.yaml.in/yaml/v3"

	"spwn.sh/app/cli/application/gateway"
)

// value: the sentences the command line says by itself and the words it draws inside them, read from its one list,
// `messages.yaml`, by their id. A word exits with nothing of its own.
func Messages(raw []byte) (map[string]gateway.Message, error) {
	type said struct {
		ID   string `yaml:"id"`
		Exit int    `yaml:"exit"`
		Says string `yaml:"says"`
	}
	var declared struct {
		Messages []said `yaml:"messages"`
		Words    []said `yaml:"words"`
	}
	if err := yaml.Unmarshal(raw, &declared); err != nil {
		return nil, err
	}
	messages := map[string]gateway.Message{}
	for _, m := range append(declared.Messages, declared.Words...) {
		messages[m.ID] = gateway.Message{ID: m.ID, Says: m.Says, Exit: m.Exit}
	}
	return messages, nil
}
