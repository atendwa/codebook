package store

import "os"

type Store struct {
	Path string
}

// Save writes once.
func (s *Store) Save(body []byte) error {
	return os.WriteFile(s.Path, body, limit(0o600))
}

func limit(mode os.FileMode) os.FileMode { return mode }
