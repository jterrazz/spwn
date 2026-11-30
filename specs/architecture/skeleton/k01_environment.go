package skeleton

import (
	"fmt"
	"io/fs"
	"path"
	"regexp"
	"strings"
)

var ruleK01 = Rule{ID: "K-01", Name: "only the adapter of the configuration reads the environment", Protects: "how the program runs is read once, in one place, and each unit is handed its own section: no unit reads a variable of its own", Check: Tree.environment}

var environment = regexp.MustCompile(`\bos\.(Getenv|LookupEnv|Environ|ExpandEnv)\b|\bprocess\.env\b|\bimport\.meta\.env\b`)

func (t Tree) environment() []string {
	var v []string
	for _, file := range t.zoneFiles(isCode) {
		reader := path.Join(t.program(), cliFace, readerAdapter)
		if strings.HasPrefix(file, configurationAdapter+"/") || strings.HasPrefix(file, reader+"/") || t.proof(file) || strings.Contains(file, ".test.") {
			continue
		}
		raw, _ := fs.ReadFile(t.FS, file)
		if said := environment.FindString(string(raw)); said != "" {
			v = append(v, fmt.Sprintf("%s: says %s: only %s reads the environment; a unit declares its section of the configuration and is handed its values", file, said, configurationAdapter))
		}
	}
	return v
}
