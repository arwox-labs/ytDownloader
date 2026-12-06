# Releases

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
