package terminal

import "go.yaml.in/yaml/v3"

// value: what the command line reads of its list of commands, `commands.yaml`: the commands whose call has another
// name, by their words, and the commands declared `closed`, which answer with Spwn closed.
func Commands(raw []byte) (excepted map[string]string, closed []string, err error) {
	var declared struct {
		Commands []struct {
			Name   string `yaml:"name"`
			Closed bool   `yaml:"closed"`
		} `yaml:"commands"`
		Exceptions []struct {
			Command string `yaml:"command"`
			Call    string `yaml:"call"`
		} `yaml:"exceptions"`
	}
	if err := yaml.Unmarshal(raw, &declared); err != nil {
		return nil, nil, err
	}
	excepted = map[string]string{}
	for _, e := range declared.Exceptions {
		excepted[e.Command] = e.Call
	}
	for _, c := range declared.Commands {
		if c.Closed {
			closed = append(closed, c.Name)
		}
	}
	return excepted, closed, nil
}
