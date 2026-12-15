package application

import (
	"context"
	"encoding/json"
	"errors"
	"maps"
	"path"
	"slices"
	"strings"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/os/project/contract"
	"spwn.sh/core/os/project/internal/application/gateway"
	"spwn.sh/core/os/project/internal/domain"
)

// value: the projects of the folder Spwn runs in: its own, `.`, and each folder right under it that holds one.
type Projects struct {
	Files  gateway.Files
	Agents gateway.Agents
}

// value: a project read and planned: its declaration, its agents as it was handed them, the issues its rules find,
// what each run folder should hold, the record of the last apply, what is there now, and the changes between them.
type planned struct {
	declared domain.Declared
	agents   contract.Kept
	issues   []contract.Issue
	rendered map[string][]byte
	record   map[string]string
	held     map[string]domain.Held
	changes  domain.Changes
}

func (p Projects) List(ctx context.Context, _ contract.None) (contract.Projects, error) {
	folders, err := p.folders(ctx)
	if err != nil {
		return contract.Projects{}, err
	}
	listed := contract.Projects{Projects: []contract.Listed{}}
	for _, folder := range folders {
		read, err := p.plan(ctx, folder)
		if err != nil {
			return contract.Projects{}, err
		}
		changes := read.changes
		applied := !domain.Blocked(read.issues) && len(changes.Adds)+len(changes.Overwrites)+len(changes.Removes) == 0
		listed.Projects = append(listed.Projects, contract.Listed{Name: read.declared.Name, Folder: folder, Agents: len(read.agents.Agents), Applied: applied})
	}
	return listed, nil
}

func (p Projects) Show(ctx context.Context, in contract.Named) (contract.Project, error) {
	folder := "."
	if in.Project != "" {
		found, err := p.named(ctx, in.Project)
		if err != nil {
			return contract.Project{}, err
		}
		folder = found
	}
	declared, err := p.declared(ctx, folder)
	if err != nil {
		return contract.Project{}, err
	}
	return shown(folder, declared), nil
}

// invariant: a new project is a new folder and nothing else: a name the folder already holds is refused before any
// file is written, and every file of it is written below it, its starter agent by the Agent space's own creation.
func (p Projects) Create(ctx context.Context, in contract.New) (contract.Project, error) {
	harness, err := p.creatable(ctx, in)
	if err != nil {
		return contract.Project{}, err
	}
	files := domain.Starting(in.Name, harness)
	for _, name := range slices.Sorted(maps.Keys(files)) {
		full := path.Join(in.Name, name)
		if err := p.Files.Make(ctx, path.Dir(full)); err != nil {
			return contract.Project{}, contract.Unreadable.Because(full, err)
		}
		if err := p.Files.Write(ctx, full, files[name], domain.Held{}); err != nil {
			return contract.Project{}, contract.Unreadable.Because(full, err)
		}
	}
	if err := p.Agents.Start(ctx, in.Name, domain.FirstAgent, harness); err != nil {
		return contract.Project{}, unreadable(in.Name, err)
	}
	return shown(in.Name, domain.Declared{Name: in.Name, Harness: harness}), nil
}

func (p Projects) CreatePlan(ctx context.Context, in contract.New) (call.Plan, error) {
	harness, err := p.creatable(ctx, in)
	if err != nil {
		return call.Plan{}, err
	}
	writes := p.Agents.Starting(in.Name, domain.FirstAgent)
	for name := range domain.Starting(in.Name, harness) {
		writes = append(writes, path.Join(in.Name, name))
	}
	slices.Sort(writes)
	return call.Plan{Steps: []string{"make the folder " + in.Name + " and write the project in it"}, Writes: writes}, nil
}

func (p Projects) creatable(ctx context.Context, in contract.New) (string, error) {
	harness := in.Harness
	if harness == "" {
		harness = contract.Starter
	}
	switch {
	case !domain.Valid(in.Name):
		return "", contract.BadName.Of(in.Name)
	case !slices.Contains(domain.Harnesses(), harness):
		return "", contract.UnknownHarness.Of(harness)
	}
	names, _, err := p.Files.List(ctx, ".")
	if err != nil {
		return "", err
	}
	if slices.Contains(names, in.Name) {
		return "", contract.Exists.Of(in.Name)
	}
	return harness, nil
}

func (p Projects) Plan(ctx context.Context, _ contract.None) (contract.Plan, error) {
	read, err := p.plan(ctx, ".")
	if err != nil {
		return contract.Plan{}, err
	}
	return contract.Plan{Project: read.declared.Name, Valid: !domain.Blocked(read.issues), Issues: read.issues, Adds: read.changes.Adds, Overwrites: read.changes.Overwrites, Removes: read.changes.Removes}, nil
}

func (p Projects) ApplyPlan(ctx context.Context, _ contract.None) (call.Plan, error) {
	read, err := p.applicable(ctx)
	if err != nil {
		return call.Plan{}, err
	}
	plan := call.Plan{Steps: []string{}, Writes: []string{}}
	for _, change := range read.changes.Adds {
		plan.Steps, plan.Writes = append(plan.Steps, "add "+change.Path), append(plan.Writes, change.Path)
	}
	for _, change := range read.changes.Overwrites {
		plan.Steps, plan.Writes = append(plan.Steps, "overwrite "+change.Path+byHand(change)), append(plan.Writes, change.Path)
	}
	for _, change := range read.changes.Removes {
		plan.Steps = append(plan.Steps, "remove "+change.Path+byHand(change))
	}
	plan.Writes = append(plan.Writes, domain.Record)
	return plan, nil
}

func byHand(change contract.Change) string {
	if change.ByHand {
		return ", changed by hand"
	}
	return ""
}

// invariant: what an apply writes is what the plan says now, in its order: the adds, the overwrites, then the
// removals. The first change that cannot be made stops the rest, and the record then keeps what was made and, for each
// change not made, what it held before; the record is written last, and one that cannot be written leaves the one
// before whole.
func (p Projects) Apply(ctx context.Context, _ contract.None) (contract.Applied, error) {
	read, err := p.applicable(ctx)
	if err != nil {
		return contract.Applied{}, err
	}
	kept := maps.Clone(read.record)
	maps.DeleteFunc(kept, func(name, _ string) bool { return !domain.InRunFolder(name) })
	for _, change := range slices.Concat(read.changes.Adds, read.changes.Overwrites) {
		if err := p.write(ctx, change.Path, read.rendered[change.Path], read.held[change.Path]); err != nil {
			return contract.Applied{}, p.stopped(ctx, kept, change.Path, err)
		}
		kept[change.Path] = read.changes.Next[change.Path]
	}
	for _, change := range read.changes.Removes {
		if err := p.Files.Remove(ctx, change.Path, read.held[change.Path]); err != nil {
			return contract.Applied{}, p.stopped(ctx, kept, change.Path, err)
		}
		delete(kept, change.Path)
	}
	if err := p.keep(ctx, read.changes.Next); err != nil {
		return contract.Applied{}, contract.NotRecorded.Because(domain.Record, err)
	}
	return contract.Applied{Project: read.declared.Name, Adds: read.changes.Adds, Overwrites: read.changes.Overwrites, Removes: read.changes.Removes}, nil
}

func (p Projects) stopped(ctx context.Context, kept map[string]string, at string, err error) error {
	if kept := p.keep(ctx, kept); kept != nil {
		return contract.NotWritten.Because(at+", and the record "+domain.Record+" was not kept either", err)
	}
	return contract.NotWritten.Because(at, err)
}

func (p Projects) write(ctx context.Context, name string, data []byte, held domain.Held) error {
	if err := p.Files.Make(ctx, path.Dir(name)); err != nil {
		return err
	}
	return p.Files.Write(ctx, name, data, held)
}

func (p Projects) keep(ctx context.Context, record map[string]string) error {
	data, err := json.MarshalIndent(record, "", "  ")
	if err != nil {
		return err
	}
	was, err := p.Files.Read(ctx, domain.Record)
	if err != nil {
		return err
	}
	return p.write(ctx, domain.Record, append(data, '\n'), was.Held)
}

func (p Projects) applicable(ctx context.Context) (planned, error) {
	read, err := p.plan(ctx, ".")
	if err != nil {
		return planned{}, err
	}
	for _, issue := range read.issues {
		if issue.Blocks {
			return planned{}, contract.Invalid.Of(issue.Path + ": " + issue.Says)
		}
	}
	return read, nil
}

// invariant: the diff reads and changes nothing but what the plan reads: a file apply wrote that is no longer what it
// wrote, one it wrote that is gone, and a run folder of an agent the project has no file of.
func (p Projects) Diff(ctx context.Context, _ contract.None) (contract.Drift, error) {
	read, err := p.plan(ctx, ".")
	if err != nil {
		return contract.Drift{}, err
	}
	drift := contract.Drift{Project: read.declared.Name, Rows: []contract.Row{}}
	for _, recorded := range slices.Sorted(maps.Keys(read.record)) {
		held := read.held[recorded]
		switch {
		case !domain.InRunFolder(recorded):
		case !held.There:
			drift.Rows = append(drift.Rows, contract.Row{Path: recorded, Says: "apply wrote it, and it is gone"})
		case held.Sum != read.record[recorded]:
			drift.Rows = append(drift.Rows, contract.Row{Path: recorded, Says: "changed by hand since apply wrote it"})
		}
	}
	agents, _, err := p.Files.List(ctx, domain.State+"/agents")
	if err != nil {
		return contract.Drift{}, err
	}
	for _, agent := range agents {
		if !slices.ContainsFunc(read.agents.Agents, func(kept contract.Agent) bool { return kept.Name == agent }) {
			drift.Rows = append(drift.Rows, contract.Row{Path: domain.RunFolder(agent), Says: "a run folder of an agent the project has no file of"})
		}
	}
	return drift, nil
}

// invariant: a plan reads the project's file, its agents as the Agent space hands them with their prompts, the
// record, and each path it would change, and nothing else; a project whose rules block it renders nothing, and so
// plans no change.
func (p Projects) plan(ctx context.Context, folder string) (planned, error) {
	declared, err := p.declared(ctx, folder)
	if err != nil {
		return planned{}, err
	}
	kept, err := p.Agents.Agents(ctx, folder)
	if err != nil {
		return planned{}, unreadable(folder, err)
	}
	read := planned{declared: declared, agents: kept, rendered: map[string][]byte{}, held: map[string]domain.Held{}}
	read.issues = domain.Rules(declared, kept)
	if !domain.Blocked(read.issues) {
		for _, agent := range kept.Agents {
			for _, file := range domain.Render(domain.HarnessOf(declared), agent.Says) {
				read.rendered[domain.RunFolder(agent.Name)+"/"+file.Path] = file.Data
			}
		}
	}
	read.record = p.recorded(ctx, folder)
	for _, name := range domain.Paths(read.rendered, read.record) {
		held, err := p.Files.Read(ctx, path.Join(folder, name))
		if err != nil {
			return planned{}, err
		}
		read.held[name] = held.Held
	}
	read.changes = domain.ChangesOf(read.rendered, read.record, read.held)
	return read, nil
}

// invariant: the record is read as untrusted: one that is not there, does not read, or is not a map of sums is no
// record, and a path of it outside a run folder is never read nor obeyed.
func (p Projects) recorded(ctx context.Context, folder string) map[string]string {
	record := map[string]string{}
	read, err := p.Files.Read(ctx, path.Join(folder, domain.Record))
	if err != nil || !read.Held.There || json.Unmarshal(read.Bytes, &record) != nil {
		return map[string]string{}
	}
	return record
}

func (p Projects) declared(ctx context.Context, folder string) (domain.Declared, error) {
	declared, found, err := p.Files.Declared(ctx, folder)
	switch {
	case err != nil:
		return domain.Declared{}, err
	case !found:
		return domain.Declared{}, contract.NoProject.Of(folder)
	}
	return declared, nil
}

// value: the folders that hold a project: the one Spwn runs in, then each folder right under it, in the order of
// their names; the state of a project is never one, and a name the door does not give as a folder holding a plain
// spwn.yaml, a file or a link, holds none.
func (p Projects) folders(ctx context.Context) ([]string, error) {
	var folders []string
	if _, found, err := p.Files.Declared(ctx, "."); err != nil {
		return nil, err
	} else if found {
		folders = append(folders, ".")
	}
	names, _, err := p.Files.List(ctx, ".")
	if err != nil {
		return nil, err
	}
	for _, name := range names {
		if strings.HasPrefix(name, ".") {
			continue
		}
		read, err := p.Files.Read(ctx, path.Join(name, contract.File))
		if err == nil && read.Held.There {
			folders = append(folders, name)
		}
	}
	return folders, nil
}

func (p Projects) named(ctx context.Context, name string) (string, error) {
	folders, err := p.folders(ctx)
	if err != nil {
		return "", err
	}
	for _, folder := range folders {
		declared, err := p.declared(ctx, folder)
		if err != nil {
			return "", err
		}
		if declared.Name == name {
			return folder, nil
		}
	}
	return "", contract.UnknownProject.Of(name)
}

// invariant: what the Agent space could not read or make is the project's unreadable file, named as the door named
// it, else by the project's folder.
func unreadable(folder string, err error) error {
	var said *failure.Error
	if errors.As(err, &said) && said.Subject != "" {
		return contract.Unreadable.Because(said.Subject, err)
	}
	return contract.Unreadable.Because(folder, err)
}

func shown(folder string, declared domain.Declared) contract.Project {
	return contract.Project{Name: declared.Name, Folder: folder, File: path.Join(folder, contract.File), Harness: domain.HarnessOf(declared)}
}
