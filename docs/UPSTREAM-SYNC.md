# Update from upstream

Use these steps to bring changes from the original project into this project.

## Add the upstream source

Add the upstream remote once. Then fetch its branches.

```sh
git remote add upstream https://github.com/aandrew-me/ytDownloader
git fetch upstream
```

## Merge upstream changes

Merge upstream into your own branch. Resolve any conflicts, then build and check the app.

```sh
git fetch upstream
git merge upstream/main
npm run refresh
```

Check that the app works after the build.
