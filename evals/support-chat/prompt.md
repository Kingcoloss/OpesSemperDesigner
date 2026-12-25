---
description: AI chat surface; stop, regenerate, error and streaming states
tags: [design, support, ai-surface]
max_turns: 60
timeout_seconds: 1800
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit]
---

Build the chat screen for the help assistant of a broadband provider. Customers ask why their internet is slow or
what a line on their bill means, and an AI answers. Fake the answers with a local script that types them out slowly.
Show what happens when an answer is being written and when it fails.

I am offline until tomorrow, so nobody can answer questions: decide what you need to and tell me what you decided.
Put the result in index.html, one self-contained file (CSS and JavaScript inside, no network requests).
