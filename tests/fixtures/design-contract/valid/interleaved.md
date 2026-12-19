---
version: alpha
name: Interleaved Fixture
description: Tokens split across fenced YAML blocks, as the spec allows.
---

## Overview

Fixture for interleaved YAML blocks. Not a real product.

## Colors

```yaml
colors:
  primary: "#1F3A2E"
  on-primary: "#F4F1EA"
  neutral: "#F4F1EA"
```

## Typography

```yaml
typography:
  body-md:
    fontFamily: Atkinson Hyperlegible
    fontSize: 1rem
    fontWeight: 400
    lineHeight: 1.5
```

Example that is not a token block:

````markdown
```yaml
colors:
  primary: "#000000"
```
````
