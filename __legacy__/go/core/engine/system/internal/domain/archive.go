package domain

import (
	"archive/tar"
	"archive/zip"
	"bytes"
	"compress/gzip"
	"errors"
	"io"
	"strings"

	"spwn.sh/core/engine/system/contract"
)

// value: one entry of an archive, read whole: its clean name, whether it is a folder, its bytes and whether it runs.
type Entry struct {
	Name   string
	Folder bool
	Bytes  []byte
	Runs   bool
}

// invariant: an archive is read whole before anything lands, and refused whole: a zip, a tar or a gzipped tar; each
// entry a plain file or a folder under a clean name, none named twice, and what is read held to the bounds as it is
// read, never as a header claims, so a member that lies about its size is stopped at the bound all the same.
func Entries(archive []byte, into string, bounds contract.Bounds) ([]Entry, error) {
	if bounds.Most <= 0 {
		bounds.Most = DefaultArchive
	}
	if bounds.Entries <= 0 {
		bounds.Entries = DefaultEntries
	}
	var read []Entry
	var err error
	switch {
	case bytes.HasPrefix(archive, []byte("PK\x03\x04")) || bytes.HasPrefix(archive, []byte("PK\x05\x06")):
		read, err = zipped(archive, into, bounds)
	case bytes.HasPrefix(archive, []byte{0x1f, 0x8b}):
		var inflated *gzip.Reader
		if inflated, err = gzip.NewReader(bytes.NewReader(archive)); err != nil {
			return nil, contract.Hostile.Because(into, err)
		}
		read, err = tarred(inflated, into, bounds)
	case len(archive) > 262 && string(archive[257:262]) == "ustar":
		read, err = tarred(bytes.NewReader(archive), into, bounds)
	default:
		return nil, contract.Hostile.Because(into, errors.New("it is no zip and no tar"))
	}
	if err != nil {
		return nil, err
	}
	return read, nil
}

type counter struct {
	into    string
	bounds  contract.Bounds
	total   int64
	entries int
	named   map[string]bool
}

// value: the bounds an archive is held to when its caller names none: 64 MiB in all, 10,000 entries; one entry may
// take the whole of what is left.
const (
	DefaultArchive int64 = 64 << 20
	DefaultEntries       = 10_000
)

func (c *counter) entry(name string) (string, error) {
	c.entries++
	if c.bounds.Entries > 0 && c.entries > c.bounds.Entries {
		return "", contract.Overflowing.Because(c.into, errors.New("too many entries"))
	}
	clean := strings.TrimSuffix(name, "/")
	if strings.Contains(clean, "\\") {
		return "", contract.Hostile.Because(c.into, errors.New(name+": a name with a backslash"))
	}
	if _, err := Clean(clean); err != nil {
		return "", contract.Hostile.Because(c.into, errors.New(name+": a name that leaves the archive"))
	}
	if c.named[clean] {
		return "", contract.Hostile.Because(c.into, errors.New(name+": written twice"))
	}
	c.named[clean] = true
	return clean, nil
}

func (c *counter) take(name string, body io.Reader) ([]byte, error) {
	each, left := c.bounds.MostEach, c.bounds.Most-c.total
	if each <= 0 || left < each {
		each = left
	}
	data, err := io.ReadAll(io.LimitReader(body, each+1))
	if err != nil {
		return nil, contract.Hostile.Because(c.into, err)
	}
	if int64(len(data)) > each {
		return nil, contract.Overflowing.Because(c.into, errors.New(name+": past its bound"))
	}
	c.total += int64(len(data))
	return data, nil
}

func zipped(archive []byte, into string, bounds contract.Bounds) ([]Entry, error) {
	reader, err := zip.NewReader(bytes.NewReader(archive), int64(len(archive)))
	if err != nil {
		return nil, contract.Hostile.Because(into, err)
	}
	c := &counter{into: into, bounds: bounds, named: map[string]bool{}}
	var entries []Entry
	for _, file := range reader.File {
		mode := file.Mode()
		folder := mode.IsDir()
		if !folder && !mode.IsRegular() {
			return nil, contract.Hostile.Because(into, errors.New(file.Name+": no plain file and no folder"))
		}
		name, err := c.entry(file.Name)
		if err != nil {
			return nil, err
		}
		entry := Entry{Name: name, Folder: folder, Runs: mode&0o100 != 0}
		if !folder {
			body, err := file.Open()
			if err != nil {
				return nil, contract.Hostile.Because(into, err)
			}
			entry.Bytes, err = c.take(file.Name, body)
			_ = body.Close()
			if err != nil {
				return nil, err
			}
		}
		entries = append(entries, entry)
	}
	return entries, nil
}

func tarred(source io.Reader, into string, bounds contract.Bounds) ([]Entry, error) {
	reader := tar.NewReader(source)
	c := &counter{into: into, bounds: bounds, named: map[string]bool{}}
	var entries []Entry
	for {
		header, err := reader.Next()
		switch {
		case errors.Is(err, io.EOF):
			return entries, nil
		case err != nil:
			return nil, contract.Hostile.Because(into, err)
		}
		folder := header.Typeflag == tar.TypeDir
		if !folder && header.Typeflag != tar.TypeReg {
			return nil, contract.Hostile.Because(into, errors.New(header.Name+": no plain file and no folder"))
		}
		name, err := c.entry(header.Name)
		if err != nil {
			return nil, err
		}
		entry := Entry{Name: name, Folder: folder, Runs: header.Mode&0o100 != 0}
		if !folder {
			if entry.Bytes, err = c.take(header.Name, reader); err != nil {
				return nil, err
			}
		}
		entries = append(entries, entry)
	}
}
