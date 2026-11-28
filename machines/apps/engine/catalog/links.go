package catalog

import "slices"

// value: how a package installed by one method leans on another: it
// requires it, it requires one of a group (a setting's), its method is
// provided by it, or its method's manager is it.

type LinkKind string

const (
	LinkRequires      LinkKind = "requires"
	LinkRequiresOneOf LinkKind = "requires-one-of"
	LinkProvidedBy    LinkKind = "provided-by"
	LinkManager       LinkKind = "manager"
)

// value: one link of a package: its kind and the packages it names, any one of
// which serves; every kind but requires-one-of names one.

type Link struct {
	Kind     LinkKind
	Packages []string
}

func (l Link) Names(pkg string) bool {
	// value: whether the link leans on that package.
	return slices.Contains(l.Packages, pkg)
}

func (c Catalog) Links(it Package, method string, sys System) []Link {
	// invariant: the one list of what a package by a method leans on, read by
	// the resolution, which brings a package in and orders it, by what keeps
	// an extra another one there still needs, and, through InstallLinks,
	// by apps.install; a package never leans on itself.
	m := chosen(it, method, sys)
	return c.links(it.Name, slices.Concat(it.Requires, m.Requires), it.RequiresOneOf, m.ProvidedBy, method)
}

func (c Catalog) InstallLinks(t App, in Install, sys System) []Link {
	// invariant: Links for an app by the method key of the install a
	// machine carries, on that machine's system: the method the plan
	// chooses there, never another of the same key.
	var method string
	if in != nil {
		method = string(in.Method())
	}
	p, ok := c.Package(t.Name)
	if !ok {
		return c.links(t.Name, t.Requires, nil, "", method)
	}
	return c.Links(p.Package, method, sys)
}

func (c Catalog) links(name string, requires, oneOf []string, by, method string) []Link {
	var out []Link
	var said []string
	for _, r := range requires {
		if r != name && !slices.Contains(said, r) {
			said = append(said, r)
			out = append(out, Link{Kind: LinkRequires, Packages: []string{r}})
		}
	}
	if len(oneOf) > 0 {
		out = append(out, Link{Kind: LinkRequiresOneOf, Packages: slices.Clone(oneOf)})
	}
	if by != "" && by != name {
		out = append(out, Link{Kind: LinkProvidedBy, Packages: []string{by}})
	}
	if owner, ok := c.Manager(method); ok && owner != name {
		out = append(out, Link{Kind: LinkManager, Packages: []string{owner}})
	}
	return out
}

func (c Catalog) ManagerKeys() []string {
	// value: every method key a manager package of the catalog installs by,
	// in the catalog's order: the words `--to` and `--manager` take.
	var out []string
	for _, p := range c.Packages {
		for _, k := range p.Package.Manages {
			out = append(out, string(k))
		}
	}
	return out
}

func (c Catalog) Manager(method string) (string, bool) {
	// value: the package that manages a method key, when one does.
	for _, p := range c.Packages {
		if slices.Contains(p.Package.Manages, ManagerKey(method)) {
			return p.Package.Name, true
		}
	}
	return "", false
}

// invariant: the method a package is carried by is its method by that key
// for this system, else its first method by that key; its provider and
// its own requires are that method's.
func chosen(it Package, method string, sys System) MethodSpec {
	if m, ok := matching(it, method, sys); ok {
		return m
	}
	for _, m := range it.Methods {
		if m.Method() == method {
			return m
		}
	}
	return MethodSpec{}
}

func matching(it Package, method string, sys System) (MethodSpec, bool) {
	for _, m := range it.Methods {
		if m.Method() == method && m.Matches(sys) {
			return m, true
		}
	}
	return MethodSpec{}, false
}

func (c Catalog) OnSystem(t App, k MachineKind, sys System) App {
	// invariant: an app as a machine of that kind and system installs it:
	// each method key it has there is the one method of that key the plan
	// chooses on that system, the one its links are read from, so the plan,
	// its requires and the install read one selection. A key no method of
	// which matches the system keeps the kind's installs.
	p, ok := c.Package(t.Name)
	if !ok || sys.OS == "" {
		return t
	}
	out := make([]LivesOn, 0, len(t.Installs))
	took := map[Method]bool{}
	for _, l := range t.Installs {
		if !slices.Equal(l.Kinds, []MachineKind{k}) {
			out = append(out, l)
			continue
		}
		key := l.Install.Method()
		m, ok := matching(p.Package, string(key), sys)
		switch {
		case !ok:
			out = append(out, l)
		case !took[key]:
			took[key] = true
			out = append(out, LivesOn{Kinds: l.Kinds, Install: m.install(p.Package.Provides)})
		}
	}
	t.Installs = out
	return t
}
