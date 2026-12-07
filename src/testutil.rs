//! Scratch folders for tests. Each test gets its own folder under the system temp dir.

use std::fs;
use std::path::PathBuf;

/// A new, empty folder `ho-<tag>-<pid>` in the temp dir. An old one with the same name is removed first.
pub fn scratch(tag: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("ho-{tag}-{}", std::process::id()));
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();
    dir
}
