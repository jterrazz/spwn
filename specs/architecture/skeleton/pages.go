package skeleton

import (
	"io/fs"
	"path"
	"regexp"
	"slices"
	"strings"
)

const (
	presenters = "page"
)

// value: one key of the envelope `--json` answers in: what it holds, and whether it may be empty.
type Slot struct {
	Key   string `yaml:"key"`
	Holds string `yaml:"holds"`
	Empty bool   `yaml:"empty"`
}

var (
	jsonTag = regexp.MustCompile("`json:\"([a-z]+)[\",]")

	scriptBlocks = regexp.MustCompile(`(?s)\nexport type Block =(.*?);\n\n`)
	scriptKind   = regexp.MustCompile(`readonly kind: '(\w+)'`)
)

// value: a key of a shape as one side writes or reads it: whether it may be left out, and its type in the words of
// TypeScript, a list written `T[]`.
type treeKey struct {
	optional bool
	is       string
}

func (k treeKey) String() string {
	if k.optional {
		return "optional " + k.is
	}
	return "required " + k.is
}

const pageBrick = kernel + "/page"

// value: the API of extensions in the other language: its folder, and the file its surface is read from.
const (
	scriptFolder = api + "/package"
	scriptEntry  = scriptFolder + "/src/index.ts"
)

var (
	scriptExport = regexp.MustCompile(`(?m)^export (?:async )?(type|interface|function|const) (\w+)`)
)

// value: the exported surface of the API in the other language: every name its entry exports, each with what it is,
// sorted.
func ScriptSurface(fsys fs.FS) (string, error) {
	if _, err := fs.Stat(fsys, scriptEntry); err != nil {
		return "", err
	}
	var declared []string
	for _, exported := range scriptExport.FindAllStringSubmatch(scriptSource(fsys), -1) {
		declared = append(declared, exported[2]+" "+exported[1]+"\n")
	}
	slices.Sort(declared)
	return strings.Join(declared, ""), nil
}

// value: the source of the API in the other language: its entry and the files beside it, which the entry exports
// whole, one after the other.
func scriptSource(fsys fs.FS) string {
	folder := path.Dir(scriptEntry)
	entries, _ := fs.ReadDir(fsys, folder)
	source := ""
	for _, entry := range entries {
		if !entry.IsDir() && strings.HasSuffix(entry.Name(), ".ts") {
			raw, _ := fs.ReadFile(fsys, path.Join(folder, entry.Name()))
			source += "\n" + string(raw) + "\n"
		}
	}
	return source
}

// value: the committed report of the surface in the other language.
const ScriptReport = scriptFolder + "/api.txt"
