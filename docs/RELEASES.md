# Releases

There are 0 published releases. There is 1 draft release, `floating-drop-afe7d6a`, with 0 files.
The automatic workflow has not been run manually yet.

## Current release process

Releases are manual. Build the app on Windows, then attach the `.exe` file to the release by hand.

## Automatic release workflow

The workflow in `.github/workflows/main.yml` already describes automatic builds for these targets:

- `macos-arm64`
- `macos-intel`
- `linux-x64`
- `linux-arm64`
- `windows-x64`

It runs when code is pushed to the `release` branch or when started manually with `workflow_dispatch`. It creates a draft release with the version from `package.json`.
