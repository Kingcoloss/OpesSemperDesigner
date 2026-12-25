---
type: regex
target: { source: file, path: index.html }
pattern: '<script[^>]+src\s*=\s*["'']?(?:https?:)?//|(?:href|src|action)\s*=\s*["'']?\s*javascript:'
flags: i
match: not_contains
---
