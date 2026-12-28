# Reporting a security issue

Use [private vulnerability reporting](https://github.com/veyra-lang/engine/security/advisories/new) when available. If the private form is unavailable, ask a maintainer for a private channel without putting sensitive details in an issue. The current preview receives fixes.

Identify the revision, operating system, player, export format and smallest example that shows the issue. Use invented data. Leave out credentials, personal recordings and private projects.

## Project boundaries

A game can contain executable code and imported assets. Inspect third-party projects before building them. Use a disposable working directory and resource limits for untrusted material. The CLI, native builds and compilers inherit permissions from their host.

The [playtest server](manual/agents.md) opens a selected recording. An editor or assistant may forward results to a model provider. Use the included samples before sharing private game content.

The local preview server binds to loopback. Keep the offline editor’s exported project files and recovery copies under your control. Test updates with copies. Steam examples contain placeholders and never require signing or upload credentials for verification.
