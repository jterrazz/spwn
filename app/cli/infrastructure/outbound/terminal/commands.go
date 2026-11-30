package terminal

import (
	"maps"
	"strings"

	"go.yaml.in/yaml/v3"
)

// value: what the command line reads of its list of commands, `commands.yaml`: the commands whose call has another
// name, by their words, a bare noun among them, which is the call of the command declared `bare`; the bare nouns the
// extensions declare, handed in; and the commands declared `closed`, which answer with Spwn closed.
func Commands(raw []byte, bare map[string]string) (excepted map[string]string, closed []string, err error) {
	var declared struct {
		Commands []struct {
			Name   string `yaml:"name"`
			Closed bool   `yaml:"closed"`
			Bare   bool   `yaml:"bare"`
		} `yaml:"commands"`
		Exceptions []struct {
			Command string `yaml:"command"`
			Call    string `yaml:"call"`
		} `yaml:"exceptions"`
	}
	if err := yaml.Unmarshal(raw, &declared); err != nil {
		return nil, nil, err
	}
	excepted = maps.Clone(bare)
	if excepted == nil {
		excepted = map[string]string{}
	}
	for _, e := range declared.Exceptions {
		excepted[e.Command] = e.Call
	}
	for _, c := range declared.Commands {
		if c.Closed {
			closed = append(closed, c.Name)
		}
		noun, verb, two := strings.Cut(c.Name, " ")
		if _, given := excepted[noun]; !c.Bare || !two || given {
			continue
		}
		excepted[noun] = noun + "." + verb
		if call, given := excepted[c.Name]; given {
			excepted[noun] = call
		}
	}
	return excepted, closed, nil
}
