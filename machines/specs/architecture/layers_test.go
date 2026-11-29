package architecture_test

import (
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"go/types"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"sync"
	"testing"

	"golang.org/x/tools/go/packages"
)

const module = "github.com/jterrazz/studio-station/apps/engine"

const (
	cobra  = "github.com/spf13/cobra"
	pflag  = "github.com/spf13/pflag"
	fang   = "charm.land/fang/v2"
	lip    = "charm.land/lipgloss/v2"
	huh    = "charm.land/huh/v2"
	tea    = "charm.land/bubbletea/v2"
	bubble = "charm.land/bubbles/v2"
	term   = "github.com/charmbracelet/x/term"
	ansi   = "github.com/charmbracelet/x/ansi"
	cprof  = "github.com/charmbracelet/colorprofile"
	std    = "std"
	sshPkg = "golang.org/x/crypto/ssh"
	// value: the YAML 1.2 decoder the catalog's package files are read with.
	yamlPkg       = "go.yaml.in/yaml/v3"
	catalogModule = "github.com/jterrazz/studio-station/catalog"
)

// invariant: the import table of docs/concepts/architecture.md, owned HERE. A
// package matches the row with the most specific pattern: an exact path beats
// `x/*`, a longer prefix beats a shorter. `std` is the standard library minus
// forbiddenStd; a forbidden member is re-allowed only by its name in a row. A
// library outside the module is allowed by its exact import path, or by
// `x/*` for the packages under x: a row that names x/crypto/ssh may not
// import ssh/agent through it.
func importTable() map[string][]string {
	// value: what a surface reaches the use cases by: the kernel's calls,
	// confirmations and machines, each family's model and calls.
	calls := make([]string, 0, 3+2*len(families()))
	calls = append(calls, "core/call", "core/confirm", "core/machine")
	for _, f := range families() {
		calls = append(calls, f, f+"/calls")
	}
	organism := []string{"ui/molecule", "ui/atom", "ui/token", "page", lip, bubble + "/*", huh, std}
	template := append(slices.Clone(organism), "ui/organism")
	return map[string][]string{
		"cmd/station":                {"wire", "os"},
		"cmd/generate":               append([]string{"catalog", "disk", "core/verdict", "core/fail", "core/finding", "core/guide", "core/journal", "core/section", "surface/cli/words", "cmd/generate/pages", "page", "ui/render/json", "os", "flag", std}, calls...),
		"cmd/generate/pages":         {"page", "pages", "pages/*", "engine", "agents", "skills", "project", "teams", "automations", "machines", "ports", "images", "setup", "overview", "activity", "apps", "settings", "disk", "accounts", "background", "awake", "devices", "permissions", "machinefile", "core/journal", "core/machine", "catalog", "ui/token", std},
		"wire":                       {"*", fang, cobra, "os", "os/signal", "syscall", "runtime/debug", "net/netip", std},
		"surface/cli":                {"surface/cli/kit", cobra, std},
		"surface/cli/kit":            append([]string{"output", "page", "core/fail", "core/secret", "surface/cli/words", "core/store", "engine", "catalog", "testing", cobra, pflag, std}, calls...),
		"surface/cli/*":              append([]string{"surface/cli/kit", "core/fail", "engine", "page", "pages/*", "catalog", cobra, pflag, std}, calls...),
		"engine":                     {"platform/local", "catalog", "setup", "core/call/lanes", "ports", "ports/contract", "background", "background/contract", "accounts", "accounts/contract", "settings", "settings/contract", "machines", "machines/contract", "images", "setup", "setup/contract", "core/store", "core/adapter/fake", "machines/adapter/fake", std, "activity", "ports/calls", "awake", "awake/contract", "awake/calls", "permissions", "net/netip"},
		"machines/adapter/ssh":       {"machines/contract", "machines/contract/contracttest", sshPkg, sshPkg + "/knownhosts", sshPkg + "/agent", "platform/local", "platform/local/localtest", "net/netip", std},
		"remote/adapter/door":        {"platform/local", sshPkg, std},
		"machines/adapter/tart":      {"platform/local", "machines", "machines/contract", "machines/contract/contracttest", "images/contract", "core/call", "net/netip", std},
		"platform/local":             {"os", "os/exec", "os/user", "net", "net/http", "syscall", "unsafe", "golang.org/x/sys/unix", std},
		"platform/local/localtest":   {"platform/local", "testing", "testing/fstest", "net", std},
		"catalog":                    {catalogModule, yamlPkg, std},
		"page":                       {"core/secret", std},
		"pages":                      {"page", "catalog", std},
		"pages/*":                    {"page", "pages", "pages/*", "agents", "skills", "project", "teams", "automations", "core/call/lanes", "core/finding", "core/journal", "core/machine", "core/section", "engine", "machines", "ports", "images", "setup", "overview", "activity", "apps", "settings", "disk", "accounts", "background", "awake", "devices", "permissions", "machinefile", "catalog", std},
		"ui/token":                   {lip, term, std},
		"ui/atom":                    {"core/size", "ui/token", "page", lip, bubble + "/spinner", std},
		"ui/molecule":                {"ui/atom", "ui/token", "page", lip, std},
		"ui/organism":                organism,
		"ui/template":                template,
		"ui/render":                  {"ui/render/*", "page", "ui/token", ansi, std},
		"ui/render/tty":              append(slices.Clone(template), "ui/template", ansi, cprof, tea),
		"ui/render/pipe":             {"page", "ui/token", "ui/atom", std},
		"ui/render/json":             {"page", std},
		"ui/help":                    {"ui/token", fang, lip, std},
		"output":                     {"page", "ui/render/*", "core/fail", "core/secret", std},
		"core/*":                     {"core/*", std},
		"core/adapter/*":             {"core/*", "platform/local", "golang.org/x/sys/unix", std},
		"core/adapter/fake":          {"core/*", "world", std},
		"core/contract/contracttest": {"core/*", "testing", std},
		"core/fail":                  {"core/finding", std},
		"core/goes":                  {"testing/synctest", std},
	}
}

func forbiddenStd(path string) bool {
	switch path {
	case "os", "os/exec", "os/signal", "os/user", "net", "net/http", "syscall", "io/ioutil",
		"flag", "log", "testing", "testing/fstest", "unsafe", "plugin", "runtime/debug":
		return true
	}
	return strings.HasPrefix(path, "net/") || strings.HasPrefix(path, "testing/")
}

// invariant: the standard packages that reach the file system without importing
// os (filepath.Walk, Glob, EvalSymlinks); core, which does no I/O, imports none.
func readsFiles(row, path string) bool {
	return strings.HasPrefix(row, "core") && path == "path/filepath"
}

var testImports = []string{"testing", "testing/fstest", "flag", "os", "path/filepath", "platform/local/localtest"}

type symbolRule struct {
	symbols []string
	owners  []string
	tests   bool
}

// invariant: the forbidden symbols, matched on the resolved object as
// `<package path>.<name>` or `<package path>.<receiver type>.<name>`; a `*`
// symbol stands for every member of its package. The first matching rule
// judges. A symbol is always allowed inside its own package.
func symbolRules() []symbolRule {
	return []symbolRule{
		{symbols: []string{"os.Getenv", "os.LookupEnv", "os.Setenv", "os.UserHomeDir", "os.Hostname", "os.Geteuid"}, owners: []string{"platform/local", "platform/darwin"}},
		{symbols: []string{"os.Environ", "os.Args", "os.Exit", "os.Stdin", "os.Stdout", "os.Stderr"}, owners: []string{"cmd/station"}},
		{symbols: []string{"os.ReadFile", "os.ReadDir", "os.WriteFile", "os.MkdirAll"}, owners: []string{"platform/local", "platform/darwin", "machines/adapter/ssh", "cmd/generate"}, tests: true},
		{symbols: []string{"os.Getpid", "syscall.SIGTERM"}, owners: []string{"wire", "platform/local"}},
		{symbols: []string{"os.File", "os.File.Fd", "os.Interrupt"}, owners: []string{"platform/local", "wire"}},
		{symbols: []string{"os.*", "os/exec.*", "syscall.*", "os/user.*"}, owners: []string{"platform/local", "platform/darwin"}},
		{symbols: []string{"net.*"}, owners: []string{"platform/local", "platform/local/localtest"}, tests: true},
		{symbols: []string{"net/http.*"}, owners: []string{"platform/local"}},
		{symbols: []string{sshPkg + ".*"}, owners: []string{"machines/adapter/ssh", "remote/adapter/door"}},
		{symbols: []string{sshPkg + "/knownhosts.*", sshPkg + "/agent.*"}, owners: []string{"machines/adapter/ssh"}},
		{symbols: []string{"fmt.Print", "fmt.Println", "fmt.Printf", "log.*", "print", "println"}},
		{symbols: []string{"fmt.Fprint", "fmt.Fprintln", "fmt.Fprintf", "io.WriteString", "io.Copy", "io.CopyN"}, owners: []string{"output", "ui/render/*", "platform/local", "cmd/generate"}},
		{symbols: cobraWriters(), owners: []string{"surface/cli/kit", "wire"}},
		{symbols: []string{"time.Now", "time.Since", "time.Until", "time.Sleep", "time.After", "time.Tick", "time.NewTimer", "time.NewTicker", "time.AfterFunc"}, owners: []string{"platform/local", "platform/darwin", "machines/adapter/ssh", "ui/render/tty"}},
		{symbols: []string{"path/filepath.Glob", "path/filepath.Walk", "path/filepath.WalkDir", "path/filepath.EvalSymlinks", "path/filepath.Abs", "io/fs.WalkDir", "io/fs.Glob"}, owners: []string{"platform/local", "platform/local/localtest"}},
		{symbols: paletteSymbols(), owners: []string{"ui/token"}},
		{symbols: []string{lip + ".*"}, owners: []string{"ui/*"}},
		{symbols: []string{bubble + "/key.*"}, owners: []string{"ui/organism", "ui/render/tty"}},
		{symbols: []string{bubble + "/spinner.New", module + "/ui/token.Spinner"}, owners: []string{"ui/atom"}},
		{symbols: []string{bubble + "/spinner.*"}, owners: []string{"ui/atom", "ui/render/tty"}},
		{symbols: []string{tea + ".*", bubble + "/*"}, owners: []string{"ui/organism", "ui/render/tty"}},
		{symbols: []string{huh + ".*"}, owners: []string{"ui/organism", "ui/render/tty"}},
		{symbols: []string{fang + ".*"}, owners: []string{"ui/help", "wire"}},
		{symbols: prefixed(module+"/core/fail.", "Silent", "Interruption"), owners: []string{"surface/cli/kit", "wire"}},
		{symbols: append(prefixed(module+"/output.", "NewWriter", "Detect", "For"), module+"/output.Writer.*"), owners: []string{"surface/cli/kit", "wire"}},
	}
}

func cobraWriters() []string {
	return prefixed(cobra+".Command.", "Print", "Println", "Printf", "PrintErr", "PrintErrln", "PrintErrf",
		"OutOrStdout", "OutOrStderr", "ErrOrStderr", "InOrStdin", "SetOut", "SetErr", "SetIn", "SetOutput")
}

func paletteSymbols() []string {
	return []string{lip + ".Color", lip + ".RGBColor", "image/color.RGBA", "image/color.NRGBA"}
}

func prefixed(prefix string, names ...string) []string {
	out := make([]string, len(names))
	for i, n := range names {
		out[i] = prefix + n
	}
	return out
}

var hexRe = regexp.MustCompile(`#[0-9a-fA-F]{6}\b`)

type file struct {
	pkg     string
	path    string
	rel     string
	test    bool
	syntax  *ast.File
	info    *types.Info
	types   *types.Package
	fset    *token.FileSet
	imports []string
}

type finding struct{ rule, where, what string }

type world struct {
	root     string
	files    []*file
	packages map[string]bool
	// value: the source files cgo rewrote before compiling (repo-relative):
	// their syntax reaches the rules only as cgo's output.
	cgo []string
	// value: the text of every Go file under apps/engine/ that is not a
	// test, repo-relative, whatever its build tags or the host's GOOS, with
	// the overlay applied.
	raw map[string]string
}

func readRaw(t *testing.T, root string, overlay map[string]string) map[string]string {
	t.Helper()
	raw := map[string]string{}
	fsys := os.DirFS(root)
	err := fs.WalkDir(fsys, "apps/engine", func(rel string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() && (d.Name() == "testdata" || d.Name() == "node_modules") {
			return fs.SkipDir
		}
		if d.IsDir() || !strings.HasSuffix(rel, ".go") || strings.HasSuffix(rel, "_test.go") {
			return nil
		}
		data, err := fs.ReadFile(fsys, rel)
		if err != nil {
			return err
		}
		raw[rel] = string(data)
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	for rel, src := range overlay {
		if strings.HasPrefix(rel, "apps/engine/") && strings.HasSuffix(rel, ".go") && !strings.HasSuffix(rel, "_test.go") {
			raw[rel] = src
		}
	}
	return raw
}

func repoRoot(t *testing.T) string {
	t.Helper()
	root, err := filepath.Abs("../..")
	if err != nil {
		t.Fatal(err)
	}
	return root
}

func load(t *testing.T, overlay map[string]string) *world {
	t.Helper()
	root := repoRoot(t)
	cfg := &packages.Config{
		Dir:     root,
		Tests:   true,
		Mode:    packages.NeedName | packages.NeedImports | packages.NeedSyntax | packages.NeedTypes | packages.NeedTypesInfo | packages.NeedFiles | packages.NeedCompiledGoFiles,
		Overlay: map[string][]byte{},
	}
	for name, src := range overlay {
		cfg.Overlay[filepath.Join(root, name)] = []byte(src)
	}
	pkgs, err := packages.Load(cfg, "./apps/engine/...")
	if err != nil {
		t.Fatal(err)
	}
	w := &world{root: root, packages: map[string]bool{}, raw: readRaw(t, root, overlay)}
	seen := map[string]bool{}
	for _, p := range pkgs {
		if strings.HasSuffix(p.ID, ".test") {
			continue
		}
		for _, e := range p.Errors {
			t.Errorf("%s: %v", p.ID, e)
		}
		rel, ok := strings.CutPrefix(strings.TrimSuffix(p.PkgPath, "_test"), module+"/")
		if !ok {
			continue
		}
		w.packages[rel] = true
		for _, g := range p.GoFiles {
			if !slices.Contains(p.CompiledGoFiles, g) && !seen["cgo:"+g] {
				seen["cgo:"+g] = true
				r, _ := filepath.Rel(root, g)
				w.cgo = append(w.cgo, r)
			}
		}
		for i, syntax := range p.Syntax {
			path := p.CompiledGoFiles[i]
			if seen[path] {
				continue
			}
			seen[path] = true
			f := &file{pkg: rel, path: path, test: strings.HasSuffix(path, "_test.go"), syntax: syntax, info: p.TypesInfo, types: p.Types, fset: p.Fset}
			f.rel, _ = filepath.Rel(root, path)
			for _, spec := range syntax.Imports {
				ip, _ := strconv.Unquote(spec.Path.Value)
				f.imports = append(f.imports, ip)
			}
			w.files = append(w.files, f)
		}
	}
	return w
}

func matches(pattern, pkg string) bool {
	if pattern == "*" {
		return true
	}
	if base, ok := strings.CutSuffix(pattern, "/*"); ok {
		return strings.HasPrefix(pkg, base+"/")
	}
	return pattern == pkg
}

func rowOf(pkg string) (string, bool) {
	best, score := "", -1
	for pattern := range importTable() {
		if !matches(pattern, pkg) {
			continue
		}
		s := len(pattern) * 2
		if !strings.HasSuffix(pattern, "/*") {
			s = 1 << 20
		}
		if s > score {
			best, score = pattern, s
		}
	}
	return best, score >= 0
}

func (f *file) at(pos token.Pos) string {
	p := f.fset.Position(pos)
	return fmt.Sprintf("%s:%d", f.rel, p.Line)
}

func allowedImport(row, pkg, ip string, test bool) bool {
	allowed := importTable()[row]
	if test {
		allowed = append(slices.Clone(allowed), testImports...)
		if ip == module+"/"+pkg {
			return true
		}
	}
	if rel, ok := strings.CutPrefix(ip, module+"/"); ok {
		for _, a := range allowed {
			if matches(a, rel) {
				return true
			}
		}
		return false
	}
	first, _, _ := strings.Cut(ip, "/")
	if !strings.Contains(first, ".") {
		if slices.Contains(allowed, ip) {
			return true
		}
		return slices.Contains(allowed, std) && !forbiddenStd(ip) && !readsFiles(row, ip)
	}
	for _, a := range allowed {
		if base, ok := strings.CutSuffix(a, "/*"); (ok && strings.HasPrefix(ip, base+"/")) || ip == a {
			return true
		}
	}
	return false
}

func ruleRows(w *world) []finding {
	var out []finding
	for _, pkg := range sortedKeys(w.packages) {
		if p, ruled := placeOf(pkg); ruled && p.row != rowPresentation {
			continue
		}
		if _, ok := rowOf(pkg); !ok {
			out = append(out, finding{"rows", "apps/engine/" + pkg, "no row of the import table names this package"})
		}
	}
	return out
}

func ruleImports(w *world) []finding {
	var out []finding
	for _, f := range w.files {
		row, ok := rowOf(f.pkg)
		if !ok {
			continue
		}
		for i, ip := range f.imports {
			if !allowedImport(row, f.pkg, ip, f.test) {
				out = append(out, finding{"imports", f.at(f.syntax.Imports[i].Pos()), fmt.Sprintf("row %q may not import %q", row, ip)})
			}
		}
	}
	return out
}

func objectKey(obj types.Object) (key, pkg string) {
	if b, ok := obj.(*types.Builtin); ok {
		return b.Name(), ""
	}
	if obj.Pkg() == nil {
		return "", ""
	}
	pkg = obj.Pkg().Path()
	if fn, ok := obj.(*types.Func); ok {
		if recv := fn.Signature().Recv(); recv != nil {
			t := recv.Type()
			if p, ok := t.(*types.Pointer); ok {
				t = p.Elem()
			}
			if named, ok := t.(*types.Named); ok {
				return pkg + "." + named.Obj().Name() + "." + obj.Name(), pkg
			}
			return "", pkg
		}
	}
	if v, ok := obj.(*types.Var); ok && v.IsField() {
		return "", pkg
	}
	if obj.Parent() != obj.Pkg().Scope() {
		return "", pkg
	}
	return pkg + "." + obj.Name(), pkg
}

func symbolMatches(symbol, key, pkg string) bool {
	if base, ok := strings.CutSuffix(symbol, ".*"); ok {
		return pkg == base
	}
	if base, ok := strings.CutSuffix(symbol, "/*"); ok {
		return pkg == base || strings.HasPrefix(pkg, base+"/")
	}
	return symbol == key
}

func ruleSymbols(w *world) []finding {
	var out []finding
	rules := symbolRules()
	for _, f := range w.files {
		self := module + "/" + f.pkg
		ast.Inspect(f.syntax, func(n ast.Node) bool {
			id, ok := n.(*ast.Ident)
			if !ok {
				return true
			}
			obj := f.info.Uses[id]
			if obj == nil {
				return true
			}
			key, pkg := objectKey(obj)
			if key == "" || pkg == self {
				return true
			}
			for _, r := range rules {
				if !slices.ContainsFunc(r.symbols, func(s string) bool { return symbolMatches(s, key, pkg) }) {
					continue
				}
				if (r.tests && f.test) || slices.ContainsFunc(r.owners, func(o string) bool { return matches(o, f.pkg) }) {
					return true
				}
				out = append(out, finding{"symbols", f.at(id.Pos()), fmt.Sprintf("%s is not allowed in %q", key, f.pkg)})
				return true
			}
			return true
		})
	}
	return out
}

func ruleSystemtest(w *world) []finding {
	var out []finding
	for _, f := range w.files {
		for i, ip := range f.imports {
			if ip == module+"/platform/local/localtest" && !f.test {
				out = append(out, finding{"systemtest", f.at(f.syntax.Imports[i].Pos()), "platform/local/localtest is imported outside a _test.go file"})
			}
		}
	}
	return out
}

func literals(f *file, visit func(lit *ast.BasicLit, value string)) {
	ast.Inspect(f.syntax, func(n ast.Node) bool {
		lit, ok := n.(*ast.BasicLit)
		if !ok || (lit.Kind != token.STRING && lit.Kind != token.CHAR) {
			return true
		}
		value := lit.Value
		if lit.Kind == token.STRING {
			if v, err := strconv.Unquote(lit.Value); err == nil {
				value = v
			}
		} else if r, _, _, err := strconv.UnquoteChar(strings.Trim(lit.Value, "'"), '\''); err == nil {
			value = string(r)
		}
		visit(lit, value)
		return true
	})
}

func ruleANSI(w *world) []finding {
	var out []finding
	for _, f := range w.files {
		literals(f, func(lit *ast.BasicLit, value string) {
			if strings.Contains(value, "\x1b[") || strings.Contains(lit.Value, `\x1b[`) || strings.Contains(lit.Value, `\033[`) {
				out = append(out, finding{"ansi", f.at(lit.Pos()), "an ANSI escape literal: styles come from theme, erasures from x/ansi"})
			}
		})
	}
	return out
}

func rulePalette(w *world) []finding {
	var out []finding
	for _, f := range w.files {
		if f.pkg == "ui/token" {
			continue
		}
		literals(f, func(lit *ast.BasicLit, value string) {
			if hexRe.MatchString(value) {
				out = append(out, finding{"palette", f.at(lit.Pos()), "a hex color outside ui/token"})
			}
		})
		ast.Inspect(f.syntax, func(n ast.Node) bool {
			if id, ok := n.(*ast.Ident); ok {
				if obj := f.info.Uses[id]; obj != nil {
					key, _ := objectKey(obj)
					if slices.Contains(paletteSymbols(), key) {
						out = append(out, finding{"palette", f.at(id.Pos()), key + " outside ui/token"})
					}
				}
			}
			return true
		})
	}
	return out
}

func isFunc(t types.Type) bool {
	_, ok := t.Underlying().(*types.Signature)
	return ok
}

func ruleCatalog(w *world) []finding {
	var out []finding
	for _, f := range w.files {
		if f.pkg != "catalog" || f.test {
			continue
		}
		ast.Inspect(f.syntax, func(n ast.Node) bool {
			switch v := n.(type) {
			case *ast.FuncLit:
				out = append(out, finding{"catalog", f.at(v.Pos()), "a func literal in the catalogue"})
			case *ast.StructType:
				for _, field := range v.Fields.List {
					if t := f.info.TypeOf(field.Type); t != nil && isFunc(t) {
						out = append(out, finding{"catalog", f.at(field.Pos()), "a func-typed field in the catalogue"})
					}
				}
			}
			return true
		})
		for _, decl := range f.syntax.Decls {
			gen, ok := decl.(*ast.GenDecl)
			if !ok {
				continue
			}
			for _, spec := range gen.Specs {
				vs, ok := spec.(*ast.ValueSpec)
				if !ok {
					continue
				}
				for _, name := range vs.Names {
					if obj := f.info.Defs[name]; obj != nil && isFunc(obj.Type()) {
						out = append(out, finding{"catalog", f.at(name.Pos()), "a func-typed package-level value in the catalogue"})
					}
				}
			}
		}
	}
	return out
}

// invariant: the models whose refusals reach the kit as errors, worded by
// its failures_*.go; the other families word theirs as codes in their calls.
func wordedByKit() []string { return []string{"machines", "setup", "ports", "awake"} }

func ruleWorded(w *world) []finding {
	worded := map[string]bool{}
	for _, f := range w.files {
		if f.pkg != "surface/cli/kit" || !strings.HasPrefix(filepath.Base(f.path), "failures_") {
			continue
		}
		ast.Inspect(f.syntax, func(n ast.Node) bool {
			call, ok := n.(*ast.CallExpr)
			if !ok || len(call.Args) != 2 {
				return true
			}
			sel, ok := call.Fun.(*ast.SelectorExpr)
			if !ok || sel.Sel.Name != "As" {
				return true
			}
			if obj := f.info.Uses[sel.Sel]; obj == nil || obj.Pkg() == nil || obj.Pkg().Path() != "errors" {
				return true
			}
			t := f.info.TypeOf(call.Args[1])
			for {
				p, ok := t.(*types.Pointer)
				if !ok {
					break
				}
				t = p.Elem()
			}
			if named, ok := t.(*types.Named); ok && named.Obj().Pkg() != nil {
				worded[named.Obj().Pkg().Path()+"."+named.Obj().Name()] = true
			}
			return true
		})
	}
	var out []finding
	for _, f := range w.files {
		if !slices.Contains(wordedByKit(), f.pkg) || f.test {
			continue
		}
		for _, decl := range f.syntax.Decls {
			gen, ok := decl.(*ast.GenDecl)
			if !ok || gen.Tok != token.TYPE {
				continue
			}
			for _, spec := range gen.Specs {
				ts, ok := spec.(*ast.TypeSpec)
				if !ok {
					continue
				}
				if !ts.Name.IsExported() || !strings.HasSuffix(ts.Name.Name, "Error") {
					continue
				}
				if !worded[f.types.Path()+"."+ts.Name.Name] {
					out = append(out, finding{"worded", f.at(ts.Pos()), ts.Name.Name + " is no errors.As target of apps/engine/surface/cli/kit/failures_*.go"})
				}
			}
		}
	}
	return out
}

var kinds = []string{"invariant:", "hazard:", "outside:", "value:"}

func commentFindings(fset *token.FileSet, rel string, syntax *ast.File) []finding {
	if ast.IsGenerated(syntax) {
		return nil
	}
	var out []finding
	for _, group := range syntax.Comments {
		first := group.List[0].Text
		if strings.HasPrefix(first, "//go:") || strings.HasPrefix(first, "//nolint") {
			continue
		}
		text := strings.TrimSpace(strings.TrimPrefix(strings.TrimPrefix(first, "//"), "/*"))
		if !slices.ContainsFunc(kinds, func(k string) bool { return strings.HasPrefix(text, k) }) {
			out = append(out, finding{"comments", fmt.Sprintf("%s:%d", rel, fset.Position(group.Pos()).Line), "a comment that does not open with invariant:, hazard:, outside: or value:"})
		}
	}
	return out
}

func ruleComments(w *world) []finding {
	var out []finding
	for _, f := range w.files {
		out = append(out, commentFindings(f.fset, f.rel, f.syntax)...)
	}
	dir := filepath.Join(w.root, "specs", "architecture")
	entries, _ := os.ReadDir(dir)
	fset := token.NewFileSet()
	for _, e := range entries {
		if !strings.HasSuffix(e.Name(), ".go") {
			continue
		}
		syntax, err := parser.ParseFile(fset, filepath.Join(dir, e.Name()), nil, parser.ParseComments)
		if err != nil {
			out = append(out, finding{"comments", e.Name(), err.Error()})
			continue
		}
		out = append(out, commentFindings(fset, filepath.Join("specs", "architecture", e.Name()), syntax)...)
	}
	return out
}

func ruleRegistries(w *world) []finding {
	var out []finding
	for _, f := range w.files {
		for _, decl := range f.syntax.Decls {
			switch d := decl.(type) {
			case *ast.FuncDecl:
				if d.Recv == nil && d.Name.Name == "init" {
					out = append(out, finding{"registries", f.at(d.Pos()), "an init() function"})
				}
			case *ast.GenDecl:
				if d.Tok != token.VAR || f.pkg == "catalog" {
					continue
				}
				for _, spec := range d.Specs {
					vs, ok := spec.(*ast.ValueSpec)
					if !ok {
						continue
					}
					for _, name := range vs.Names {
						obj := f.info.Defs[name]
						if obj == nil {
							continue
						}
						switch obj.Type().Underlying().(type) {
						case *types.Slice, *types.Map:
							out = append(out, finding{"registries", f.at(name.Pos()), "a package-level slice or map: a mutable registry"})
						}
					}
				}
			}
		}
	}
	return out
}

// invariant: rule 12: the raw byte streams reach only a leaf declared
// Plumbing, in the same file as its kit.Leaf literal.
func ruleStreams(w *world) []finding {
	var out []finding
	for _, f := range w.files {
		if f.pkg == "surface/cli/kit" || f.test {
			continue
		}
		plumbing, calls := false, []token.Pos{}
		ast.Inspect(f.syntax, func(n ast.Node) bool {
			switch x := n.(type) {
			case *ast.KeyValueExpr:
				if k, ok := x.Key.(*ast.Ident); ok && k.Name == "Plumbing" {
					if v, ok := x.Value.(*ast.Ident); ok && v.Name == "true" {
						plumbing = true
					}
				}
			case *ast.SelectorExpr:
				if x.Sel.Name != "Streams" {
					return true
				}
				if fn, ok := f.info.Uses[x.Sel].(*types.Func); ok && fn.Pkg() != nil && fn.Pkg().Path() == module+"/surface/cli/kit" {
					calls = append(calls, x.Pos())
				}
			}
			return true
		})
		if !plumbing {
			for _, at := range calls {
				out = append(out, finding{"streams", f.at(at), "kit.IO.Streams outside a leaf declared Plumbing"})
			}
		}
	}
	return out
}

func sortedKeys(m map[string]bool) []string {
	keys := make([]string, 0, len(m))
	for k := range m {
		keys = append(keys, k)
	}
	slices.Sort(keys)
	return keys
}

type rule struct {
	name    string
	check   func(*world) []finding
	mutant  string
	source  string
	expects string
}

func rules() []rule {
	return []rule{
		{"Rows", ruleRows, "apps/engine/mutant/mutant.go", "package mutant\n", "apps/engine/mutant"},
		{"RowsPresentation", ruleRows, "apps/engine/ui/mutantleak/leak.go", "package mutantleak\n\nimport _ \"os/exec\"\n", "apps/engine/ui/mutantleak"},
		{"Imports", ruleImports, "apps/engine/catalog/mutant_imports.go", "package catalog\n\nimport _ \"os/exec\"\n", "apps/engine/catalog/mutant_imports.go"},
		{"ImportsCore", ruleImports, "apps/engine/core/machine/mutant_imports.go", "package machine\n\nimport _ \"os\"\n", "apps/engine/core/machine/mutant_imports.go"},
		{"ImportsDoorCrypto", ruleImports, "apps/engine/remote/adapter/door/mutant_crypto.go", "package door\n\nimport _ \"golang.org/x/crypto/curve25519\"\n", "apps/engine/remote/adapter/door/mutant_crypto.go"},
		{"ImportsDoorAgent", ruleImports, "apps/engine/remote/adapter/door/mutant_agent.go", "package door\n\nimport _ \"" + sshPkg + "/agent\"\n", "apps/engine/remote/adapter/door/mutant_agent.go"},
		{"ImportsCoreFiles", ruleImports, "apps/engine/core/section/mutant_imports.go", "package section\n\nimport _ \"path/filepath\"\n", "apps/engine/core/section/mutant_imports.go"},
		{"Symbols", ruleSymbols, "apps/engine/pages/apps/mutant_symbols.go", "package apps\n\nimport \"time\"\n\nfunc mutantNow() time.Time { return time.Now() }\n", "apps/engine/pages/apps/mutant_symbols.go"},
		{"Systemtest", ruleSystemtest, "apps/engine/ui/token/mutant_systemtest.go", "package token\n\nimport _ \"" + module + "/platform/local/localtest\"\n", "apps/engine/ui/token/mutant_systemtest.go"},
		{"ANSI", ruleANSI, "apps/engine/pages/apps/mutant_ansi.go", "package apps\n\nconst mutantBold = \"\\x1b[1m\"\n", "apps/engine/pages/apps/mutant_ansi.go"},
		{"Palette", rulePalette, "apps/engine/pages/apps/mutant_palette.go", "package apps\n\nconst mutantRed = \"#ff0000\"\n", "apps/engine/pages/apps/mutant_palette.go"},
		{"Catalog", ruleCatalog, "apps/engine/catalog/mutant_catalog.go", "package catalog\n\ntype mutantEntry struct{ Check func() bool }\n\nvar mutantDefault = mutantEntry{Check: func() bool { return true }}\n", "apps/engine/catalog/mutant_catalog.go"},
		{"Worded", ruleWorded, "apps/engine/ports/mutant_worded.go", "package ports\n\ntype UnwordedError struct{}\n\nfunc (UnwordedError) Error() string { return \"unworded\" }\n", "apps/engine/ports/mutant_worded.go"},
		{"Comments", ruleComments, "apps/engine/pages/apps/mutant_comments.go", "package apps\n\n// a comment that states no kind\nconst mutantComment = 1\n", "apps/engine/pages/apps/mutant_comments.go"},
		{"Streams", ruleStreams, "apps/engine/surface/cli/mutant/mutant_streams.go", "package mutant\n\nimport \"" + module + "/surface/cli/kit\"\n\nfunc mutantStreams(o kit.IO) { _, _ = o.Streams() }\n", "apps/engine/surface/cli/mutant"},
		{"Kit", ruleKit, "apps/engine/pages/apps/mutant_kit.go", "package apps\n\nimport _ \"" + lip + "\"\n", "apps/engine/pages/apps/mutant_kit.go"},
		{"Levels", ruleLevels, "apps/engine/ui/atom/mutant_levels.go", "package atom\n\nimport _ \"" + module + "/ui/render/json\"\n", "apps/engine/ui/atom/mutant_levels.go"},
		{"LevelsCatalog", ruleLevels, "apps/engine/ui/organism/mutant_levels.go", "package organism\n\nimport _ \"" + module + "/catalog\"\n", "apps/engine/ui/organism/mutant_levels.go"},
		{"Semantic", ruleSemantic, "apps/engine/pages/apps/mutant_semantic.go", "package apps\n\nfunc Line() string { return \"\" }\n", "apps/engine/pages/apps/mutant_semantic.go"},
		{"Glyphs", ruleGlyphs, "apps/engine/surface/cli/apps/mutant_glyphs.go", "package appscmd\n\nconst mutantMark = \"\u25cf\"\n", "apps/engine/surface/cli/apps/mutant_glyphs.go"},
		{"Presentation", rulePresentation, "apps/engine/page/mutant_presentation.go", "package page\n\ntype mutantStyled struct{ Tone int }\n", "apps/engine/page/mutant_presentation.go"},
		{"Builders", ruleBuilders, "apps/engine/surface/cli/apps/mutant_builders.go", "package appscmd\n\nimport \"" + module + "/page\"\n\nvar mutantSection = page.Section{Title: \"x\"}\n", "apps/engine/surface/cli/apps/mutant_builders.go"},
		{"Layout", ruleLayout, "apps/engine/surface/cli/apps/mutant_layout.go", "package appscmd\n\nimport \"fmt\"\n\nfunc mutantPad(x string) string { return fmt.Sprintf(\"%-20s\", x) }\n", "apps/engine/surface/cli/apps/mutant_layout.go"},
		{"LayoutRepeat", ruleLayout, "apps/engine/surface/cli/apps/mutant_layout_repeat.go", "package appscmd\n\nimport \"strings\"\n\nfunc mutantRule(n int) string { return strings.Repeat(\"-\", n) }\n", "apps/engine/surface/cli/apps/mutant_layout_repeat.go"},
		{"Cgo", ruleCgo, "apps/engine/awake/adapter/macos/mutant_cgo.go", "package macos\n\nimport \"C\"\n", "apps/engine/awake/adapter/macos/mutant_cgo.go"},
		{"PowerSafe", func(w *world) []finding { return append(rulePowerSafe(w), powerRaw(w)...) }, "apps/engine/awake/mutant_safe.go", "package awake\n\nconst mutantSafe = \"pmset -a disablesleep 1\"\n", "apps/engine/awake/mutant_safe.go"},
		{"PowerFiles", rulePowerSafe, "apps/engine/awake/adapter/macos/mutant_files.go", "package macos\n\nimport \"github.com/jterrazz/studio-station/apps/engine/platform/local\"\n\nfunc mutantWrite(files local.FS) error { return files.WriteFile(\"x\", nil, 0o600) }\n", "apps/engine/awake/adapter/macos/mutant_files.go"},
		{"HelpWords", ruleHelpWords, "apps/engine/surface/cli/use/mutant_help.go", "package usecmd\n\nimport \"" + cobra + "\"\n\nvar mutantHelp = &cobra.Command{Use: \"share\", Short: \"Share a port on the tailnet\"}\n", "apps/engine/surface/cli/use/mutant_help.go"},
		{"HelpWordsFlag", ruleHelpWords, "apps/engine/surface/cli/use/mutant_flag.go", "package usecmd\n\nimport \"" + cobra + "\"\n\nfunc mutantFlag(c *cobra.Command) { c.Flags().Bool(\"here\", false, \"this host only\") }\n", "apps/engine/surface/cli/use/mutant_flag.go"},
		{"HelpWordsConstant", ruleHelpWords, "apps/engine/surface/cli/use/mutant_constant.go", "package usecmd\n\nimport \"" + cobra + "\"\n\nconst mutantWord = \"its own config\"\n\nvar mutantMove = &cobra.Command{Use: \"move\", Short: \"Move it where \" + mutantWord + \" says\"}\n", "apps/engine/surface/cli/use/mutant_constant.go"},
		{"TreeScreams", ruleTree, "apps/engine/utils/mutant.go", "package utils\n", "apps/engine/utils"},
		{"ContractsAreWhole", ruleContracts, "apps/engine/disk/contract/mutant_contract.go", "package contract\n\ntype MutantProbe interface{ Probe() }\n", "apps/engine/disk/contract/mutant_contract.go"},
		{"TreeInside", ruleTree, "apps/engine/apps/helpers/mutant.go", "package helpers\n", "apps/engine/apps/helpers"},
		{"TreeApplies", ruleTree, "apps/engine/awake/applies.go", "package awake\n", "apps/engine/awake"},
		{"TreeAppliesElsewhere", ruleTree, "apps/engine/awake/mutant_gate.go", "package awake\n\nimport \"" + module + "/core/machine\"\n\nvar Applies = machine.Anywhere\n", "apps/engine/awake"},
		{"AgentsPackages", ruleAgentsPackages, "apps/engine/apps/mutant_agents.go", "package apps\n\nimport _ \"spwn.sh/packages/platform\"\n", "apps/engine/apps/mutant_agents.go"},
		{"FamilyImports", ruleFamilyImports, "apps/engine/apps/mutant_imports.go", "package apps\n\nimport _ \"os/exec\"\n", "apps/engine/apps/mutant_imports.go"},
		{"FamilyImportsPlatform", ruleFamilyImports, "apps/engine/disk/mutant_imports_platform.go", "package disk\n\nimport _ \"" + module + "/platform/local\"\n", "apps/engine/disk/mutant_imports_platform.go"},
		{"FamilyImportsSurfaceEngine", ruleFamilyImports, "apps/engine/surface/cli/start/mutant_engine.go", "package startcmd\n\nimport _ \"" + module + "/engine\"\n", "apps/engine/surface/cli/start/mutant_engine.go"},
		{"TechnologyWords", ruleTechnologyWords, "apps/engine/apps/mutant_words.go", "package apps\n\nconst mutantMethod = \"brew\"\n", "apps/engine/apps/mutant_words.go"},
		{"TechnologyWordsSSH", ruleTechnologyWords, "apps/engine/apps/mutant_ssh.go", "package apps\n\nvar mutantArgv = []string{\"ssh\", \"-o\", \"BatchMode=yes\", \"vm\", \"true\"}\n", "apps/engine/apps/mutant_ssh.go"},
		{"TechnologyWordsSSHPath", ruleTechnologyWords, "apps/engine/apps/mutant_ssh_path.go", "package apps\n\nconst mutantBinary = \"nohup /usr/bin/ssh vm\"\n", "apps/engine/apps/mutant_ssh_path.go"},
		{"TechnologyWordsSSHLine", ruleTechnologyWords, "apps/engine/apps/mutant_ssh_line.go", "package apps\n\nconst mutantLine = \"exec ssh -o BatchMode=yes vm\"\n", "apps/engine/apps/mutant_ssh_line.go"},
		{"OneWayIntoAVM", ruleOneWayIntoAVM, "apps/engine/apps/mutant_vm_ssh.go", "package apps\n\ntype mutantCmd struct{ Name string }\n\nvar mutantInto = mutantCmd{Name: \"ssh\"}\n", "apps/engine/apps/mutant_vm_ssh.go"},
		{"OneWayIntoAVMSCP", ruleOneWayIntoAVM, "apps/engine/apps/mutant_vm_scp.go", "package apps\n\nvar mutantCopy = []string{\"scp\", \"a\", \"vm:/tmp\"}\n", "apps/engine/apps/mutant_vm_scp.go"},
		{"OneWayIntoAVMDial", ruleOneWayIntoAVM, "apps/engine/apps/mutant_vm_dial.go", "package apps\n\nimport (\n\t\"context\"\n\n\t\"" + module + "/machines/contract\"\n)\n\nfunc mutantDial(ctx context.Context, d contract.GuestDialer) { _, _ = d.Dial(ctx, contract.GuestTarget{}) }\n", "apps/engine/apps/mutant_vm_dial.go"},
		{"OneWriterPerStore", ruleOneWriterPerStore, "apps/engine/apps/mutant_store.go", "package apps\n\nimport (\n\t\"context\"\n\n\t\"" + module + "/machines/contract\"\n)\n\nfunc mutantForget(ctx context.Context, s contract.MachineStore) { _ = s.Delete(ctx, \"api\") }\n", "apps/engine/apps/mutant_store.go"},
		{"OneWriterPerStoreBuilt", ruleOneWriterPerStore, "apps/engine/apps/mutant_store_built.go", "package apps\n\nimport \"" + module + "/machines/adapter/jsonfile\"\n\nvar mutantStore = jsonfile.New(nil, \"vms\")\n", "apps/engine/apps/mutant_store_built.go"},
		{"OneWriterPerStoreGroup", ruleOneWriterPerStore, "apps/engine/apps/contract/mutant_group.go", "package contract\n\nimport core \"" + module + "/core/contract\"\n\nfunc mutantName(p core.Preferences) error { return p.Write(\"name\", \"mutant\") }\n", "apps/engine/apps/contract/mutant_group.go"},
		{"NoOutboundLiterals", ruleNoOutboundLiterals, "apps/engine/overview/mutant_outbound.go", "package overview\n\nconst mutantLookup = \"curl -s https://ifconfig.me\"\n", "apps/engine/overview/mutant_outbound.go"},
		{"EngineNoTCP", ruleEngineNoTCP, "apps/engine/remote/serve/mutant_tcp.go", "package serve\n\ntype mutantSockets interface{ ListenTCP(ip string, port int) (any, error) }\n\nfunc mutantListen(s mutantSockets) { _, _ = s.ListenTCP(\"127.0.0.1\", 8080) }\n", "apps/engine/remote/serve/mutant_tcp.go"},
		{"NoRemoteReexec", ruleNoRemoteReexec, "apps/engine/apps/mutant_reexec.go", "package apps\n\nfunc mutantRelay(host string) []string { return []string{host, \"--\", \"station\", \"apps\", \"--json\"} }\n", "apps/engine/apps/mutant_reexec.go"},
		{"ProcessStartGuarded", ruleProcessStartGuarded, "apps/engine/platform/local/mutant_exec.go", "package local\n\nimport \"os/exec\"\n\nfunc mutantVersion() ([]byte, error) { return exec.Command(\"/usr/bin/git\", \"--version\").Output() }\n", "apps/engine/platform/local/mutant_exec.go"},
		{"NoSudoLiteral", ruleNoSudoLiteral, "apps/engine/apps/mutant_sudo.go", "package apps\n\nvar mutantRoot = []string{\"sudo\", \"brew\", \"install\"}\n", "apps/engine/apps/mutant_sudo.go"},
		{"OwnersWord", ruleOwnersWord, "apps/engine/machinefile/calls/mutant_replace.go", "package calls\n\nimport settingscalls \"" + module + "/settings/calls\"\n\nvar mutantWord = settingscalls.ApplyIn{Names: []string{\"x\"}, Replace: true}\n", "apps/engine/machinefile/calls/mutant_replace.go"},
		{"NoModelNames", ruleNoModelNames, "apps/engine/awake/mutant_models.go", "package awake\n\nfunc mutantLaptop(model string) bool { return model == \"MacBook\" }\n", "apps/engine/awake/mutant_models.go"},
		{"CallsGated", ruleCallsGated, "apps/engine/apps/calls/mutant_calls.go", "package calls\n\nimport \"" + module + "/core/call\"\n\nvar Mutant = call.Call[Deps, struct{}, struct{}]{Name: \"tools.mutant\"}\n", "apps/engine/apps/calls/mutant_calls.go"},
		{"ConfirmInUsecase", ruleConfirmInUsecase, "apps/engine/disk/calls/mutant_confirm.go", "package calls\n\nimport (\n\t\"context\"\n\n\t\"" + module + "/core/call\"\n\t\"" + module + "/core/confirm\"\n\t\"" + module + "/core/machine\"\n)\n\nvar mutantErase = call.Call[Deps, struct{}, struct{}]{Name: \"storage.mutant\", Applies: machine.Anywhere, Confirm: confirm.Erase,\n\tRun: func(context.Context, Deps, struct{}, call.Progress) (struct{}, error) { return struct{}{}, nil }}\n", "apps/engine/disk/calls/mutant_confirm.go"},
		{"JSONNeverAsks", ruleJSONNeverAsks, "apps/engine/surface/cli/stop/mutant_interactive.go", "package stopcmd\n\nimport \"" + module + "/surface/cli/kit\"\n\nfunc mutantAsks(env kit.Env) bool { return env.Interactive }\n", "apps/engine/surface/cli/stop/mutant_interactive.go"},
		{"DeleteAsksByConsequence", ruleDeleteAsksByConsequence, "apps/engine/machines/calls/mutant_delete.go", "package calls\n\nimport (\n\t\"context\"\n\n\t\"" + module + "/core/call\"\n\t\"" + module + "/core/confirm\"\n\t\"" + module + "/core/machine\"\n)\n\nvar mutantDelete = call.Call[Deps, struct{}, struct{}]{Name: \"machines.mutant\", Applies: machine.Anywhere, Confirm: confirm.Delete,\n\tRun: func(context.Context, Deps, struct{}, call.Progress) (struct{}, error) {\n\t\treturn struct{}{}, confirm.Ask(confirm.Delete, machine.Workspace, \"\", \"x\", \"\")\n\t}}\n", "apps/engine/machines/calls/mutant_delete.go"},
		{"ConfirmInUsecaseLeafAsks", ruleConfirmInUsecase, "apps/engine/surface/cli/stop/mutant_ask.go", "package stopcmd\n\nimport (\n\t\"" + module + "/page\"\n\t\"" + module + "/surface/cli/kit\"\n)\n\nfunc mutantAsk(a kit.Asker) { _, _ = a.Confirm(page.Confirm{}) }\n", "apps/engine/surface/cli/stop/mutant_ask.go"},
		{"EveryCodeWorded", ruleEveryCodeWorded, "apps/engine/apps/mutant_code.go", "package apps\n\nimport \"" + module + "/core/fail\"\n\nconst mutantCode fail.Code = \"apps.mutant\"\n", "apps/engine/apps/mutant_code.go"},
		{"EveryCodeWordedRaised", ruleEveryCodeWorded, "apps/engine/surface/cli/words/mutant_unraised.go", "package words\n\nimport \"" + module + "/core/fail\"\n\nconst mutantUnraised fail.Code = \"usage.needs-terminal\"\n", "apps/engine/surface/cli/words/mutant_unraised.go"},
		{"FeedsReadNoCall", ruleFeedsReadNoCall, "apps/engine/engine/feeds/mutant_read.go", "package feeds\n\nimport _ \"" + module + "/core/call\"\n", "apps/engine/engine/feeds/mutant_read.go"},
		{"NoSubprocessInSample", ruleNoSubprocessInSample, "apps/engine/activity/adapter/macos/mutant_exec.go", "package macos\n\nimport _ \"os/exec\"\n", "apps/engine/activity/adapter/macos/mutant_exec.go"},
		{"Vocabulary", ruleVocabularySource, "apps/engine/apps/mutant_vocabulary.go", "package apps\n\ntype mutantLease struct{ Fleet string }\n", "apps/engine/apps/mutant_vocabulary.go"},
		{"VocabularyAwake", ruleVocabularySource, "apps/engine/ports/mutant_awake.go", "package ports\n\ntype mutantStrip struct {\n\tHeld bool `json:\"power\"`\n}\n\nconst mutantHeld = \"Power session held\"\n", "apps/engine/ports/mutant_awake.go"},
		{"VMRecordLocked", ruleVMRecordLocked, "apps/engine/engine/process/mutant_record.go", "package process\n\nfunc mutantWant(v *vmState) string { return v.rec.Want }\n", "apps/engine/engine/process/mutant_record.go"},
		{"VMRecordLockedName", ruleVMRecordLocked, "apps/engine/engine/process/mutant_name.go", "package process\n\nfunc mutantRename(v *vmState) { v.name = \"other\" }\n", "apps/engine/engine/process/mutant_name.go"},
		{"FixArgsAreInputs", ruleFixArgsAreInputs, "apps/engine/disk/mutant_fix.go", "package disk\n\nimport \"" + module + "/core/finding\"\n\nvar mutantFix = finding.Fix{Call: \"disk.move\", Args: map[string]string{\"path\": \"~/.tart\"}}\n", "apps/engine/disk/mutant_fix.go"},
		{"FixArgsAreInputsConfirm", ruleFixArgsAreInputs, "apps/engine/overview/mutant_confirm.go", "package overview\n\nimport \"" + module + "/core/finding\"\n\nvar mutantDelete = finding.Fix{Call: \"machines.delete\", Args: map[string]string{\"VM\": \"linux-1\"}}\n", "apps/engine/overview/mutant_confirm.go"},
		{"FixIsAGesture", ruleFixIsAGesture, "apps/engine/overview/mutant_gesture.go", "package overview\n\nimport \"" + module + "/core/finding\"\n\nvar mutantSaid = finding.Fix{Command: \"sudo rm /x\"}\n", "apps/engine/overview/mutant_gesture.go"},
		{"OneBackgroundJob", ruleOneBackgroundJob, "apps/engine/wire/mutant_job.go", "package wire\n\nimport \"" + module + "/background/contract\"\n\nvar mutantAgentJob = contract.JobSpec{Label: \"com.jterrazz.station.agent\", Program: []string{\"station\", \"machines\", \"agent\"}}\n", "apps/engine/wire/mutant_job.go"},
		{"PermissionsOwned", rulePermissionsOwned, "apps/engine/engine/process/mutant_mdns.go", "package process\n\nconst mutantGroup = \"224.0.0.251:5353\"\n", "apps/engine/engine/process/mutant_mdns.go"},
		{"PermissionsOwnedCgo", rulePermissionsOwned, "apps/engine/engine/process/mutant_consent_darwin.go", "//go:build darwin && cgo\n\npackage process\n\n/*\nstatic int mutantStatus(void) { return SMAppServiceStatusEnabled; }\n*/\nimport \"C\"\n", "apps/engine/engine/process/mutant_consent_darwin.go"},
		{"PermissionsOwnedSplit", rulePermissionsOwned, "apps/engine/engine/process/mutant_mdns_split.go", "package process\n\nconst mutantSplit = \"224.0.0.\" + \"251\"\n", "apps/engine/engine/process/mutant_mdns_split.go"},
		{"PermissionsOwnedIPv4", rulePermissionsOwned, "apps/engine/engine/process/mutant_mdns_ipv4.go", "package process\n\nimport \"net\"\n\nvar mutantIPv4 = net.IPv4(224, 0, 0, 251)\n", "apps/engine/engine/process/mutant_mdns_ipv4.go"},
		{"PermissionsOwnedIPv6", rulePermissionsOwned, "apps/engine/engine/process/mutant_mdns_ipv6.go", "package process\n\nconst mutantIPv6 = \"[ff02::fb]:5353\"\n", "apps/engine/engine/process/mutant_mdns_ipv6.go"},
		{"PermissionsOwnedIdent", rulePermissionsOwned, "apps/engine/engine/process/mutant_send.go", "package process\n\ntype mutantSockets interface{ SendUDP(address string) error }\n", "apps/engine/engine/process/mutant_send.go"},
		{"PermissionsWrittenHere", rulePermissionsWrittenHere, "apps/engine/permissions/calls/mutant_grant.go", "package calls\n\ntype mutantCall struct {\n\tName     string\n\tHereOnly bool\n}\n\nvar mutantGrant = mutantCall{Name: \"permissions.grant\"}\n", "apps/engine/permissions/calls/mutant_grant.go"},
		{"PermissionsWrittenHereOwnOp", rulePermissionsWrittenHere, "apps/engine/engine/process/mutant_own.go", "package process\n\nimport \"" + module + "/engine\"\n\nfunc mutantOwn() {\n\town := func(_ any, _ string) {}\n\town(nil, engine.CallTellPermission)\n}\n", "apps/engine/engine/process/mutant_own.go"},
		{"GeneratorReadsEngineOnly", ruleGeneratorReadsEngineOnly, "apps/engine/cmd/generate/mutant_reads.go", "package main\n\nconst mutantSource = \"apps/desktop/src/domain/views.ts\"\n", "apps/engine/cmd/generate/mutant_reads.go"},
		{"GeneratorReadsEngineOnlyJoin", ruleGeneratorReadsEngineOnly, "apps/engine/cmd/generate/mutant_join.go", "package main\n\nimport \"path/filepath\"\n\nfunc mutantTree(root string) string { return filepath.Join(root, \"apps\", \"menubar\") }\n", "apps/engine/cmd/generate/mutant_join.go"},
		{"Registries", ruleRegistries, "apps/engine/pages/apps/mutant_registries.go", "package apps\n\nvar mutantRegistry = map[string]int{}\n\nfunc init() { mutantRegistry[\"x\"] = 1 }\n", "apps/engine/pages/apps/mutant_registries.go"},
	}
}

var (
	loadOnce                sync.Once
	cleanWorld, mutantWorld *world
)

func worlds(t *testing.T) (clean, mutant *world) {
	t.Helper()
	loadOnce.Do(func() {
		overlay := map[string]string{}
		for _, r := range rules() {
			overlay[r.mutant] = r.source
		}
		cleanWorld, mutantWorld = load(t, nil), load(t, overlay)
	})
	if cleanWorld == nil || mutantWorld == nil {
		t.Fatal("the packages under apps/engine/ did not load")
	}
	return cleanWorld, mutantWorld
}

func judge(t *testing.T, name string) {
	t.Parallel()
	clean, mutant := worlds(t)
	i := slices.IndexFunc(rules(), func(r rule) bool { return r.name == name })
	r := rules()[i]
	t.Run("holds", func(t *testing.T) {
		for _, f := range r.check(clean) {
			t.Errorf("%s: %s", f.where, f.what)
		}
	})
	t.Run("bites", func(t *testing.T) {
		for _, f := range r.check(mutant) {
			if strings.HasPrefix(f.where, r.expects) {
				return
			}
		}
		t.Errorf("the %s rule did not report the violating file %s", r.name, r.mutant)
	})
}

func TestRows(t *testing.T)             { judge(t, "Rows") }
func TestRowsPresentation(t *testing.T) { judge(t, "RowsPresentation") }

func TestImports(t *testing.T)    { judge(t, "Imports") }
func TestSymbols(t *testing.T)    { judge(t, "Symbols") }
func TestSystemtest(t *testing.T) { judge(t, "Systemtest") }
func TestANSI(t *testing.T)       { judge(t, "ANSI") }
func TestPalette(t *testing.T)    { judge(t, "Palette") }
func TestCatalog(t *testing.T)    { judge(t, "Catalog") }
func TestWorded(t *testing.T)     { judge(t, "Worded") }
func TestComments(t *testing.T)   { judge(t, "Comments") }
func TestRegistries(t *testing.T) { judge(t, "Registries") }
func TestCgo(t *testing.T)        { judge(t, "Cgo") }
func TestPowerSafe(t *testing.T)  { judge(t, "PowerSafe") }
func TestPowerFiles(t *testing.T) { judge(t, "PowerFiles") }
func TestStreams(t *testing.T)    { judge(t, "Streams") }

func TestImportsCore(t *testing.T)       { judge(t, "ImportsCore") }
func TestImportsCoreFiles(t *testing.T)  { judge(t, "ImportsCoreFiles") }
func TestImportsDoorCrypto(t *testing.T) { judge(t, "ImportsDoorCrypto") }
func TestImportsDoorAgent(t *testing.T)  { judge(t, "ImportsDoorAgent") }

func TestKit(t *testing.T)           { judge(t, "Kit") }
func TestLevels(t *testing.T)        { judge(t, "Levels") }
func TestLevelsCatalog(t *testing.T) { judge(t, "LevelsCatalog") }
func TestSemantic(t *testing.T)      { judge(t, "Semantic") }
func TestGlyphs(t *testing.T)        { judge(t, "Glyphs") }
func TestPresentation(t *testing.T)  { judge(t, "Presentation") }
func TestBuilders(t *testing.T)      { judge(t, "Builders") }
func TestLayout(t *testing.T)        { judge(t, "Layout") }
func TestLayoutRepeat(t *testing.T)  { judge(t, "LayoutRepeat") }
