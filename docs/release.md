# Versions and releases

A release is a version of the site that a person can install with no source code. It has two images in the GitHub Container Registry and a file with the install files. This document says how a release starts and what it has.

## The version

The version of the next release is the field `version` of the `package.json` in the root folder. A branch that changes code sets a new version:

| Change                                                                                    | Number            | Example        |
| ----------------------------------------------------------------------------------------- | ----------------- | -------------- |
| A fix.                                                                                    | The patch number. | 0.1.0 to 0.1.1 |
| A new feature.                                                                            | The minor number. | 0.1.1 to 0.2.0 |
| A change that makes work for the person who runs a site, for example a setting that goes. | The major number. | 0.2.0 to 1.0.0 |

The same branch adds a section for the version to [changelog.md](../changelog.md). The heading of the section is `## ` and the version.

A change to the documents only does not need a new version.

CI checks this rule on each pull request. You can run the check on your computer:

```sh
node scripts/version.mjs check --base origin/main
```

## Version 0.0.0

The version `0.0.0` means "no release yet". The Release workflow never releases it.

The repository starts with `0.0.0`, so the first push does not publish a release. The changelog already has the section for `0.1.0`. To publish the first release, set `version` to `0.1.0` in `package.json` and merge that change to `main`.

## What the Release workflow does

The workflow `.github/workflows/release.yml` starts each time CI passes on `main`.

1. **Find the version.** If the version in `package.json` already has a tag, the workflow stops. A release happens only when `main` has a version with no tag.
2. **Build.** It builds the image of the app and the image of the backup worker. It does this two times, for the two usual types of processor: `amd64` and `arm64`. A Raspberry Pi and many small home servers are `arm64`.
3. **Test.** It runs `scripts/smoke-test.sh` on the images of each type.
4. **Publish.** It puts the images in the registry, makes the tag and publishes the release on GitHub.

The publish job is in the environment **release** of the repository. To approve each release by hand, add yourself as a required reviewer of that environment in the settings of the repository.

## What a release has

For version `X.Y.Z`:

| Thing                              | Name                                                         |
| ---------------------------------- | ------------------------------------------------------------ |
| The image of the app.              | `ghcr.io/odd-orbit-software/fado:X.Y.Z` and `:latest`        |
| The image of the backup worker.    | `ghcr.io/odd-orbit-software/fado-backup:X.Y.Z` and `:latest` |
| The tag in the repository.         | `vX.Y.Z`                                                     |
| The install files.                 | `family-site-X.Y.Z.tar.gz`                                   |
| The checksum of the install files. | `SHA256SUMS`                                                 |

The text of the release on GitHub is the section of the version in the changelog.

The install files are the files of Compose, the example of `.env`, [install.md](install.md) and [backup.md](backup.md). That example of `.env` names the images of the release. Thus a site from these files stays on that version.

## One time: make the images public

GitHub makes a new image private. A person with no access to the organization cannot get a private image. After the first release, do this for `fado` and for `fado-backup`:

1. On GitHub, open the organization, then **Packages**.
2. Open the package, then **Package settings**.
3. Below **Danger Zone**, select **Change visibility**, then **Public**.

## If a release fails

Open the run on the tab **Actions** and read the failed step. After a fix on `main`, CI runs again and the Release workflow tries the same version again. To try with no change, select **Re-run failed jobs** on the run.

Sometimes the images are in the registry but the release is not on GitHub. A second run puts the same images there again. Then it publishes the release.
