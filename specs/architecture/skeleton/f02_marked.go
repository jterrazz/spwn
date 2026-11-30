package skeleton

import (
	"fmt"
	"io/fs"
	"path"
	"regexp"
	"slices"
	"strings"
)

var ruleF02 = Rule{ID: "F-02", Name: "test-only code lives in the marked places", Protects: "nothing that exists only for tests sits unmarked in the middle of product code: a fake, a stand-in and a suite are under the `specs` folder of their owner, or under the one of the root when several units share them", Check: Tree.marked}

var // value: the names a folder of test-only code is known by, each a whole segment of a path: a fake, a stand-in.
testOnly = []string{"fake", "standin"}

var // value: the clause that names the Go code of a folder, its tests excepted: a suite is a name that ends in `test`.
clause = regexp.MustCompile(`(?m)^package (\w+)$`)

// value: whether a folder is a suite: its Go code, its own tests excepted, is named with a name that ends in `test`,
// and every file that imports it is a proof. A folder nothing imports is none, and neither is one product code
// imports, whatever its name.
func (t Tree) suite(dir string, importers []string) bool {
	named := false
	for _, entry := range t.entries(dir) {
		if name := entry.Name(); !entry.IsDir() && isGo(name) && !strings.HasSuffix(name, "_test.go") {
			raw, _ := fs.ReadFile(t.FS, dir+"/"+name)
			said := clause.FindSubmatch(raw)
			named = named || said != nil && strings.HasSuffix(string(said[1]), "test")
		}
	}
	return named && len(importers) > 0 && !slices.ContainsFunc(importers, func(file string) bool { return !t.proof(file) })
}

// invariant: a folder is test-only, and is under a marked folder, when a segment of its path is exactly `fake` or
// `standin`, or when it is a suite. A name that only ends like one, in a path or on product code, is left alone.
func (t Tree) marked() []string {
	var v []string
	importers := map[string][]string{}
	for _, file := range t.goFiles() {
		for _, imported := range t.imports(file) {
			if inside, isLocal := local(imported); isLocal {
				importers[inside] = append(importers[inside], file)
			}
		}
	}
	seen := map[string]bool{}
	for _, file := range t.zoneFiles(func(string) bool { return true }) {
		for dir := path.Dir(file); dir != "."; dir = path.Dir(dir) {
			if seen[dir] {
				break
			}
			seen[dir] = true
			if (slices.Contains(testOnly, path.Base(dir)) || t.suite(dir, importers[dir])) && !t.tests(dir) {
				v = append(v, fmt.Sprintf("%s: a folder of test-only code outside a `%s` folder: a fake, a stand-in and a suite live under the `%s` of their owner, or of the root when several units share them", dir, marker, marker))
			}
		}
	}
	slices.Sort(v)
	return v
}
