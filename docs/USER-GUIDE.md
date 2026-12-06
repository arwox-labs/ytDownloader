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

## Debugging

- Run `npm run debug` to start the app with the Node inspector on port 5858.
- Run `npm start -- --devtools` to open DevTools for the main window.
- Run `npm start -- --log-file` to write the main process log to `%APPDATA%\ytdownloader\main.log` on Windows. On other systems, the log is in the user data folder.
- The basket log is `clipboard.log` in the same folder. It shows how long the clipboard read took and how long the link took to reach the basket.
- A failed download writes its exit code and the end of the yt-dlp output to `ytdlp.log` in the same folder.
- Every build writes `build-info.json` next to the project files. The startup log line `Build:` shows the version, the git commit, and the build time, so you always know which build you are running.
