package evolution

import (
	"fmt"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"spwn.sh/packages/platform"

	"spwn.sh/packages/activity"
	"spwn.sh/packages/agent/internal/mind"
)

// Fork clones a Mind from source agent to target agent.
// If layers is nil, all layers are copied. Otherwise only the specified layers.
func Fork(sourceName, targetName string, layers []string) (*ForkResult, error) {
	sourceDir, err := mind.AgentDir(sourceName)
	if err != nil {
		return nil, err
	}
	targetDir, err := mind.AgentDir(targetName)
	if err != nil {
		return nil, err
	}

	if _, err := os.Stat(sourceDir); os.IsNotExist(err) {
		return nil, fmt.Errorf("source agent %q not found", sourceName)
	}

	if _, err := os.Stat(targetDir); err == nil {
		return nil, fmt.Errorf("target agent %q already exists", targetName)
	}

	allLayers := platform.MindLayers
	if len(layers) > 0 {
		allLayers = layers
	}

	result := &ForkResult{
		Source:       sourceName,
		Target:       targetName,
		LayersCopied: []string{},
	}

	for _, layer := range allLayers {
		src := filepath.Join(sourceDir, layer)
		dst := filepath.Join(targetDir, layer)
		if _, err := os.Stat(src); os.IsNotExist(err) {
			if err := os.MkdirAll(dst, 0755); err != nil {
				return nil, fmt.Errorf("creating %s layer: %w", layer, err)
			}
			continue
		}
		if err := copyDir(src, dst); err != nil {
			return nil, fmt.Errorf("copying layer %s: %w", layer, err)
		}
		result.LayersCopied = append(result.LayersCopied, layer)
	}

	sourceSoul := filepath.Join(sourceDir, platform.SoulFileName)
	if _, err := os.Stat(sourceSoul); err == nil {
		if err := copyFile(sourceSoul, filepath.Join(targetDir, platform.SoulFileName)); err != nil {
			return nil, fmt.Errorf("copying %s: %w", platform.SoulFileName, err)
		}
	}

	sourceManifest := filepath.Join(sourceDir, "agent.yaml")
	if _, err := os.Stat(sourceManifest); err == nil {
		data, err := os.ReadFile(sourceManifest)
		if err != nil {
			return nil, fmt.Errorf("reading %s: %w", sourceManifest, err)
		}
		data = rewriteAgentName(data, targetName)
		if err := os.WriteFile(filepath.Join(targetDir, "agent.yaml"), data, 0644); err != nil {
			return nil, fmt.Errorf("writing the forked agent.yaml: %w", err)
		}
	}

	sourceEntry := filepath.Join(sourceDir, "AGENTS.md")
	if _, err := os.Stat(sourceEntry); err == nil {
		data, err := os.ReadFile(sourceEntry)
		if err != nil {
			return nil, fmt.Errorf("reading %s: %w", sourceEntry, err)
		}
		if err := os.WriteFile(filepath.Join(targetDir, "AGENTS.md"), data, 0644); err != nil {
			return nil, fmt.Errorf("writing the forked AGENTS.md: %w", err)
		}
	}

	activity.Log(activity.Event{
		Type:    activity.TypeAgentForked,
		Actor:   "user",
		Verb:    "forked",
		Target:  targetName,
		Phrase:  activity.PhraseAgentForked(sourceName, targetName),
		AgentID: targetName,
		Metadata: map[string]any{
			"source": sourceName,
			"layers": result.LayersCopied,
		},
	})

	return result, nil
}

var agentNameLine = regexp.MustCompile(`(?m)^name:\s*.*$`)

func rewriteAgentName(data []byte, name string) []byte {
	replacement := []byte("name: " + name)
	if agentNameLine.Match(data) {
		return agentNameLine.ReplaceAll(data, replacement)
	}
	return append(append(replacement, '\n'), data...)
}

// ForkResult holds the outcome of a fork operation.
type ForkResult struct {
	Source       string
	Target       string
	LayersCopied []string
}

func copyDir(src, dst string) error {
	return filepath.Walk(src, func(path string, info os.FileInfo, err error) error {
		if err != nil {
			return err
		}

		rel, _ := filepath.Rel(src, path)
		target := filepath.Join(dst, rel)

		if info.IsDir() {
			return os.MkdirAll(target, info.Mode())
		}
		return copyFile(path, target)
	})
}

func copyFile(src, dst string) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()

	if err := os.MkdirAll(filepath.Dir(dst), 0755); err != nil {
		return err
	}
	out, err := os.Create(dst)
	if err != nil {
		return err
	}
	defer out.Close()

	_, err = io.Copy(out, in)
	return err
}
