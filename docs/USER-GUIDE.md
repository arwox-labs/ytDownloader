# User guide

There are 0 published releases. There is 1 draft release, `floating-drop-afe7d6a`, with 0 files.
The automatic build workflow has not been run manually yet.

## Build the app

You need Node.js 20 or newer, Git, and npm. The file `ffmpeg/bin/ffmpeg.exe` is not included in this repository. It must be available locally.

Run the build command from the project directory:

```sh
npm run refresh
```

The command creates `release/YTDownloader_Portable.exe`.

## Use the download basket

- Drag a link into the floating window, or copy a link to the clipboard. The app adds the link automatically.
- The window is 108×64 and uses “start now” mode.
- A link is not downloaded again when its file and history entry both exist. If you delete the file or its history entry, the app accepts the link again.
- The progress bar shows the total percentage for the whole batch. It does not go down.
- Canceling a batch resets the counters.
