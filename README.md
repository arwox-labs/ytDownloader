# ytDownloader (arwox-labs build)

This is the arwox-labs build of ytDownloader in this public repository.

## Get the app

There are no published releases, so there is nothing to download yet. To build the Windows portable app, install Node.js 20 or newer, Git, and npm, then run `npm run refresh`. The output is `release/YTDownloader_Portable.exe`. See the [user guide](docs/USER-GUIDE.md).

To get the source, run:

```sh
git clone https://github.com/arwox-labs/ytDownloader.git
cd ytDownloader
npm run refresh
```

## What is different here

- The 108 by 64 basket adds a link when you drag it in.
- Copying a link to the clipboard adds it automatically.
- The progress bar shows the total percentage for the batch and does not go down.
- A download is skipped when both its file and history entry already exist.

## Documentation

- [User guide](docs/USER-GUIDE.md)
- [Releases](docs/RELEASES.md)
- [Upstream sync](docs/UPSTREAM-SYNC.md)
- [GitHub workflow](docs/BRANCHES.md)

## Upstream and credits

This repository is a fork of [aandrew-me/ytDownloader](https://github.com/aandrew-me/ytDownloader) and is licensed under GPL-3.0.

Flathub, Snap, WinGet, Scoop, and Microsoft Store packages belong to the upstream author's build, not this build.

## Want ready-made builds?

There are no releases yet; build the app with `npm run refresh`.
If you want ready-made installers for Windows, macOS, or Linux, open an issue and name your platform.
When enough people ask, we will start publishing releases for each platform instead of building them by hand.
