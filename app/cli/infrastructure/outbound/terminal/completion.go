package terminal

import (
	"cmp"
	"embed"
	"slices"
	"strings"
	"text/template"

	"go.yaml.in/yaml/v3"

	"spwn.sh/app/cli/application/gateway"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/call"
	kernel "spwn.sh/core/kernel/command"
)

//go:embed completion
var scripts embed.FS

// value: the script of each shell `completion` prints, by the name of the shell, each a template of the file of its
// shell.
var shells = template.Must(template.ParseFS(scripts, "completion/*"))

// value: what Tab offers in every shell, written from the commands a person may type: the program and the function
// its script names, each command's words with the next words and the flags it takes, then the next words after each
// beginning that names no command, the empty one first of all.
type Completion struct {
	Program  string
	Commands []gateway.Typed
}

type offer struct {
	Typed   string
	Offered string
}

type said struct {
	Program, Function string
	Commands, Nouns   []offer
}

// invariant: a shell with no template is no script; the script of one is the same table of offers in its words, so
// every shell completes the same commands.
func (c Completion) Script(shell string) (string, bool) {
	written := shells.Lookup(shell)
	if written == nil {
		return "", false
	}
	var b strings.Builder
	if err := written.Execute(&b, c.offers()); err != nil {
		return "", false
	}
	return b.String(), true
}

func (c Completion) offers() said {
	next := map[string][]string{}
	commands := map[string][]string{}
	for _, t := range c.Commands {
		words := strings.Fields(t.Words)
		for i := range words {
			before := strings.Join(words[:i], " ")
			if !slices.Contains(next[before], words[i]) {
				next[before] = append(next[before], words[i])
			}
		}
		commands[t.Words] = t.Flags
	}
	s := said{Program: c.Program, Function: "_" + strings.NewReplacer("-", "_", ".", "_").Replace(c.Program)}
	for _, words := range deepest(commands) {
		s.Commands = append(s.Commands, offer{Typed: words, Offered: strings.Join(slices.Concat(next[words], commands[words]), " ")})
	}
	for _, before := range deepest(next) {
		if _, command := commands[before]; !command {
			s.Nouns = append(s.Nouns, offer{Typed: before, Offered: strings.Join(next[before], " ")})
		}
	}
	return s
}

// value: the keys of a table, the most words first, so a shell that takes the first case that matches takes the
// longest command typed.
func deepest(table map[string][]string) []string {
	keys := make([]string, 0, len(table))
	for key := range table {
		keys = append(keys, key)
	}
	slices.SortFunc(keys, func(a, b string) int {
		return cmp.Or(cmp.Compare(strings.Count(b, " "), strings.Count(a, " ")), cmp.Compare(len(b), len(a)), strings.Compare(a, b))
	})
	return keys
}

// invariant: what a shell may complete is every command a person may type, by its words, and the flags it takes: the
// commands of `commands.yaml` but the hidden `internal` ones, then each command an extension gives, under the noun of
// its call. The flags of a command are the ones its call reads, as its usage writes them, or, for a command no call
// answers, the options `commands.yaml` gives it; then `--json` and `--help`. Nothing is written by hand, so nothing
// drifts from the calls.
func Typed(raw []byte, program kernel.Program, parts []extension.Extension) ([]gateway.Typed, error) {
	var declared struct {
		Commands []struct {
			Name   string `yaml:"name"`
			Group  string `yaml:"group"`
			Inputs []struct {
				Name string `yaml:"name"`
				As   string `yaml:"as"`
			} `yaml:"inputs"`
		} `yaml:"commands"`
	}
	if err := yaml.Unmarshal(raw, &declared); err != nil {
		return nil, err
	}
	given := map[string][]string{}
	for _, c := range declared.Commands {
		if c.Group == "internal" {
			continue
		}
		given[c.Name] = []string{}
		for _, in := range c.Inputs {
			if in.As != "argument" {
				given[c.Name] = append(given[c.Name], "--"+in.Name)
			}
		}
	}
	for _, part := range parts {
		for _, c := range part.Commands {
			noun, verb, _ := strings.Cut(c.Call, ".")
			given[noun+" "+verb] = []string{}
		}
	}
	words := make([]string, 0, len(given))
	for said := range given {
		words = append(words, said)
	}
	slices.Sort(words)
	typed := make([]gateway.Typed, 0, len(words))
	for _, said := range words {
		flags := given[said]
		if named, found := program.Named(strings.Fields(said)); found {
			flags = flagsOf(program, named)
		}
		typed = append(typed, gateway.Typed{Words: said, Flags: append(flags, "--json", "--help")})
	}
	return typed, nil
}

func flagsOf(program kernel.Program, name string) []string {
	at := slices.IndexFunc(program.Calls, func(h call.Handler) bool { return h.Meta().Name == name })
	if at < 0 {
		return []string{}
	}
	meta := program.Calls[at].Meta()
	flags := []string{}
	for _, in := range meta.Inputs {
		if in.On || !in.Argument {
			flags = append(flags, kernel.Written(in))
		}
	}
	if meta.Plans {
		flags = append(flags, "--plan")
	}
	switch {
	case meta.Names != "" || meta.Word != "":
		flags = append(flags, "--confirm")
	case meta.Confirms:
		flags = append(flags, "--yes")
	}
	return flags
}
