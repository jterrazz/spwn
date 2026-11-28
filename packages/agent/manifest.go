package agent

import (
	"errors"
	"fmt"
	"io/fs"

	intmanifest "spwn.sh/packages/agent/internal/manifest"
	"spwn.sh/packages/platform"
)

// Manifest is the parsed agent.yaml: composition + runtime config.
// Re-exported as a type alias so callers stay on the single `agent`
// import and never need to know the yaml schema lives under internal/.
type Manifest = intmanifest.Manifest

// RuntimeConfig is the per-agent runtime override.
type RuntimeConfig = intmanifest.RuntimeConfig

// DepPolicy is the per-dependency allow/deny filter declared in
// agent.yaml. Re-exported so callers (architect, compile boundary)
// can reference it without reaching into internal/.
type DepPolicy = intmanifest.DepPolicy

// ManifestPath returns the full path to an agent's manifest file.
func ManifestPath(agentName string) (string, error) {
	dir, err := AgentDir(agentName)
	if err != nil {
		return "", err
	}
	return intmanifest.Path(dir), nil
}

// LoadManifest reads the agent.yaml manifest for the given agent.
// Returns an empty Manifest (not an error) if the file doesn't exist.
func LoadManifest(agentName string) (*Manifest, error) {
	dir, err := AgentDir(agentName)
	if err != nil {
		return nil, err
	}
	m, _, err := intmanifest.Load(dir)
	return m, err
}

// LoadManifestPath reads agent.yaml from an explicit directory.
// Returns (nil, nil) when agent.yaml doesn't exist. Used by callers
// that have a resolved agent dir (e.g. the spawn pipeline) rather
// than a name.
func LoadManifestPath(agentDir string) (*Manifest, error) {
	m, ok, err := intmanifest.Load(agentDir)
	if err != nil {
		return nil, err
	}
	if !ok {
		return nil, nil
	}
	return m, nil
}

// SaveManifest writes the manifest to the given agent's agent.yaml.
func SaveManifest(agentName string, m *Manifest) error {
	dir, err := AgentDir(agentName)
	if err != nil {
		return err
	}
	files := platform.DataFiles()
	_, err = files.Stat(dir)
	files.Close()
	if errors.Is(err, fs.ErrNotExist) {
		return fmt.Errorf("agent %q %w", agentName, ErrNotFound)
	}
	if err != nil {
		return fmt.Errorf("agent %q: %w", agentName, err)
	}
	return intmanifest.Save(dir, m)
}

// AddDependency appends a dependency ref to the agent's composition
// (idempotent). Replaces the old AddTool/AddPack/AddSkill trio.
func AddDependency(agentName, ref string) error {
	m, err := LoadManifest(agentName)
	if err != nil {
		return err
	}
	for _, p := range m.Deps {
		if p == ref {
			return nil
		}
	}
	m.Deps = append(m.Deps, ref)
	return SaveManifest(agentName, m)
}

// RemoveDependency removes a dependency ref from the agent's
// composition. No-op when the ref isn't present.
func RemoveDependency(agentName, ref string) error {
	m, err := LoadManifest(agentName)
	if err != nil {
		return err
	}
	out := make([]string, 0, len(m.Deps))
	for _, p := range m.Deps {
		if p != ref {
			out = append(out, p)
		}
	}
	m.Deps = out
	return SaveManifest(agentName, m)
}

// DefaultRole returns the effective role, defaulting to "worker" if empty.
func DefaultRole(role string) string {
	if role == "" {
		return "worker"
	}
	return role
}
