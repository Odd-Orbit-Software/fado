# Work on the code

This document is for a person who changes the code. To run a site for a family, read [install.md](install.md).

## Requirements

- Node 26 or later
- pnpm 11
- Docker with Docker Compose

## Development

1. Install the dependencies:

   ```sh
   pnpm install
   ```

2. Start the database, the mail catcher, the server and the web front end:

   ```sh
   pnpm dev
   ```

3. Open <http://localhost:4300>.

| Part          | Address                                        |
| ------------- | ---------------------------------------------- |
| Web front end | `http://localhost:4300`                        |
| Server        | `http://127.0.0.1:4310`                        |
| Database      | `127.0.0.1:54320` (user `app`, password `app`) |
| Mail catcher  | `http://127.0.0.1:54326`                       |

The mail catcher keeps each email that the server sends. It delivers none of them. Open its address to read a login link or an invite.

### Sample data

This command puts a fictional family of 62 people on the tree. It also makes the admin account `dev@example.com`:

```sh
pnpm --filter @app/server db:seed
```

The command does nothing if the tree already has people.

### Page previews

The development server shows each page with sample data and no server:

| Address                                  | Page                     |
| ---------------------------------------- | ------------------------ |
| `http://localhost:4300/?preview=login`   | The login page.          |
| `http://localhost:4300/?preview=invite`  | The invite page.         |
| `http://localhost:4300/?preview=setup`   | The setup page.          |
| `http://localhost:4300/?preview=message` | A page with one message. |
| `http://localhost:4300/?preview=app`     | The pages after login.   |
| `http://localhost:4300/?preview=guest`   | A shared album.          |

`apps/web/src/preview/Preview.tsx` lists the options of each preview. For the pages after the login, `apps/web/src/preview/AppPreview.tsx` lists them. For example, `&page=/tree` shows the tree and `&page=/person/p-peg` shows a person of the sample family in `apps/web/src/preview/sampleTree.ts`. `&page=/photos` shows the sample albums in `apps/web/src/preview/sampleAlbums.ts`. `&page=/stories` shows the sample stories in `apps/web/src/preview/sampleStories.ts`. `&page=/events` shows the sample events in `apps/web/src/preview/sampleEvents.ts`. `&tour=offer` shows the offer of the tour and `&tour=2` shows its second step. The production build does not include the previews.

## Checks

| Command          | Result                                         |
| ---------------- | ---------------------------------------------- |
| `pnpm lint`      | Biome checks the format and the code rules.    |
| `pnpm format`    | Biome corrects the format.                     |
| `pnpm typecheck` | TypeScript checks each package.                |
| `pnpm test`      | Vitest runs the tests against a test database. |
| `pnpm check`     | Runs the three checks one after the other.     |

Run `pnpm check` before each commit.

## The production containers

`scripts/smoke-test.sh` builds the production images and starts them on this computer, with no HTTPS. It asks for some pages and checks their headers. Then it makes a backup, damages the data and puts the backup back. At the end it removes the containers and the data.

```sh
scripts/smoke-test.sh
```

To keep the site after the test, at <http://localhost:8085>:

```sh
KEEP=1 scripts/smoke-test.sh
```

The setup link of that site is in the log of the app container. The script prints the command that removes the site.

## Continuous integration

GitHub runs three workflows from `.github/workflows`:

| Workflow                | When                             | What it does                                                                                                      |
| ----------------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| CI (`ci.yml`)           | Each push and each pull request. | `pnpm check`, the build of the web app and `scripts/smoke-test.sh`. On a pull request it also checks the version. |
| Release (`release.yml`) | CI passes on `main`.             | Publishes a release if `package.json` has a version with no tag. See [release.md](release.md).                    |
| Deploy (`deploy.yml`)   | CI passes on `main`.             | Updates one site on a server. See [deploy.md](deploy.md).                                                         |

## Database changes

1. Change `apps/server/src/db/schema.ts`.
2. Make a migration. Replace `NAME` with a short name for the change:

   ```sh
   pnpm --filter @app/server db:generate --name NAME
   ```

3. Commit the new files in `apps/server/drizzle`. The server applies new migrations when it starts.

## Layout

| Path              | Contents                                                                          |
| ----------------- | --------------------------------------------------------------------------------- |
| `apps/server`     | The Fastify server, the API and the database schema.                              |
| `apps/web`        | The React front end.                                                              |
| `packages/shared` | Code that the server and the front end both use.                                  |
| `deploy`          | The files of Compose for the web server, the backup worker and the update script. |
| `scripts`         | The version check, the test of the containers and the files of a release.         |
| `docs`            | The documents.                                                                    |
| `.github`         | The workflows for CI, releases and deploys.                                       |
| `tools`           | Scripts that make assets.                                                         |

The product name is in `packages/shared/src/product.ts` only. Do not write the name in other code.

## Ring plates

The pages that a person sees before they log in show the tree rings from three pictures in `apps/web/src/assets/plates`:

| Picture          | Screen                                            | Contents                                                      |
| ---------------- | ------------------------------------------------- | ------------------------------------------------------------- |
| `rings.png`      | A phone.                                          | The approved rings, with a white place for the form.          |
| `rings-wide.png` | A tablet that a person holds upright.             | The full width of the trunk, with a white place for the form. |
| `rings-full.png` | A wide screen, where the form is beside the tree. | A full trunk. Each ring is one closed line.                   |

An image model drew `rings.png` from the approved design. A script makes the other pictures:

- `rings-wide.png` is `rings.png` with more trunk on each side.
- `rings-full.png` is a trunk that the script computes. No ring ends, and no ring joins a different ring. The number of the lines, their thickness and the spaces between them come from `rings.png`.
- `rings-full-medium.png` and `rings-full-small.png` are smaller copies of the full trunk with thicker lines. The browser uses them when the trunk is small on the screen.
- `rings-full.json` has the size of the full trunk, the place of its heart and the places of the year labels.

Run the script again if `rings.png` changes. To get a different full trunk, change `TRUNK_SEED` in the script:

```sh
python3 tools/make-ring-plates.py
```

The script needs Python 3 with NumPy, ImageMagick and `rsvg-convert`.

## Trunks of people

The pages after the login draw a person as the cross-section of a tree. One ring is one year of the life.

- `apps/web/src/ui/rings.ts` computes a trunk from a seed and a number of rings. The same seed always gives the same trunk. Each ring adds a positive width at each angle, so two rings cannot cross. `apps/web/test/rings.test.ts` tests this.
- `apps/web/src/ui/Trunk.tsx` draws the trunk as an SVG. The seed comes from the id of the person, so a person always has the same trunk. `Trunk` is the large drawing with the years. `TrunkMark` is the small drawing beside a name.
- The home page shows the trunk of the person whose birthday is next. `nextBirthday` in `packages/shared/src/birthdays.ts` finds that person.
- The page of a person shows the trunk with one ring marked. A touch on the rings picks a ring, and the slider below the trunk does the same for the keyboard and for a screen reader.
- `packages/shared/src/lifeline.ts` finds the length of a life, the close family, the dated events of a life and the generation of each person. It has no database code. `packages/shared/test/lifeline.test.ts` tests it.
- On the tree page, the year control shows each small trunk as large as it was in the chosen year.

## Emails

In development the server sends each email to Mailpit. Open `http://localhost:54326` to read them.

This command sends one example of each email, with the look of the family in the development database:

```sh
pnpm --filter @app/server mail:samples you@example.com
```

The pictures of the emails are in `apps/server/src/mail/art`. A tool makes them from the full ring plate and the typefaces of the site:

```sh
node tools/make-mail-art.mjs
```

| File          | Contents                                                                   |
| ------------- | -------------------------------------------------------------------------- |
| `heart.png`   | The rings around the heart of the tree, for the heart emails.              |
| `core.png`    | The strip from the heart to the bark, with the years 1900, 1950 and 2000.  |
| `years.png`   | One row for each year from 2026 to 2145. The server adds the present year. |
| `letters.png` | The capital letters for the initials of a family with no crest.            |
| `art.json`    | The sizes and the places of the pieces.                                    |

The server has no typeface, so the tool draws each piece of text as a picture. Run the tool again after a change to a ring plate or to a typeface. Do not edit a picture by hand.

The build of the web app puts the typefaces in `dist/fonts` with no hash in their names. The emails name these addresses, so do not change the names.

## Typefaces

The site uses two typefaces with the SIL Open Font License. The files are in `apps/web/src/assets/fonts`, and `apps/web/src/styles/base.css` declares them.

| Typeface     | Use                          |
| ------------ | ---------------------------- |
| Brygada 1918 | Names, titles and stories.   |
| Commissioner | Controls and all other text. |

The files are from the `@fontsource-variable` packages, version 5.3.1. Each typeface has a file for Latin letters and a file for more Latin letters, for example for Polish and Vietnamese names.
