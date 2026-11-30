package skeleton

import (
	"fmt"
	"io/fs"
	"maps"
	"path"
	"regexp"
	"slices"
	"strings"
)

var ruleE07 = Rule{ID: "E-07", Name: "no fixture carries a secret", Protects: "a fixture, a golden, a recorded journal or a line of Go is committed and read by everyone: none holds a key, a token or a password, so a secret pasted into a prompt or printed by a tool never lands in the tree", Check: Tree.unsecret}

// value: what an issued secret looks like, by the kind it is named by in a finding; the value itself is never printed.
var secretShapes = map[string]*regexp.Regexp{
	"a private key":               regexp.MustCompile(`-----BEGIN [A-Z ]*PRIVATE KEY-----`),
	"a token of GitHub":           regexp.MustCompile(`\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}`),
	"a key of an API":             regexp.MustCompile(`\bsk-[A-Za-z0-9_-]{20,}`),
	"a key of AWS":                regexp.MustCompile(`\bAKIA[0-9A-Z]{16}\b`),
	"a token of Slack":            regexp.MustCompile(`\bxox[baprs]-[A-Za-z0-9-]{10,}`),
	"a key of Tailscale":          regexp.MustCompile(`\btskey-[a-z]+-[A-Za-z0-9]{10,}`),
	"a JSON web token":            regexp.MustCompile(`\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}`),
	"a password written in clear": regexp.MustCompile(`(?i)"(password|passwd|secret|token|api_?key|private_?key)"\s*:\s*"[^"*<{$\s]{8,}"`),
}

// value: the folders a fixture lives in, and the kinds of file it is.
var fixtureFolders = []string{"specs", "testdata", "fixtures"}

var fixtureKinds = []string{".json", ".jsonl", ".yaml", ".yml", ".txt", ".golden", ".log"}

func (t Tree) unsecret() []string {
	var v []string
	seen := map[string]bool{}
	for _, file := range slices.Concat(t.zoneFiles(func(string) bool { return true }), t.codeFiles()) {
		fixture := slices.Contains(fixtureKinds, path.Ext(file)) && slices.ContainsFunc(strings.Split(path.Dir(file), "/"), func(part string) bool { return slices.Contains(fixtureFolders, part) })
		if !fixture && path.Ext(file) != ".go" || seen[file] {
			continue
		}
		seen[file] = true
		raw, err := fs.ReadFile(t.FS, file)
		if err != nil {
			continue
		}
		for _, kind := range slices.Sorted(maps.Keys(secretShapes)) {
			if at := secretShapes[kind].FindIndex(raw); at != nil {
				line := 1 + strings.Count(string(raw[:at[0]]), "\n")
				v = append(v, fmt.Sprintf("%s:%d: holds %s: a fixture is committed for everyone to read, so it carries a stand-in, never the secret", file, line, kind))
			}
		}
	}
	return t.owed("E-07", v)
}
