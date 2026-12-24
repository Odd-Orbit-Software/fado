# Fado

Fado is a private family site that a family runs on its own domain. It holds the family's photos, tree, history and events. One install serves one family.

The name is provisional. [PRODUCT.md](PRODUCT.md) describes the product. [DESIGN.md](DESIGN.md) describes the look of the pages.

## What the site has

- **Accounts.** A member signs in with a link in an email. A password is optional. Each member can invite relatives.
- **The tree.** The tree page shows the family as a drawing, with lines between the people. Each person has a page with a picture, the facts, the close family and files. The page draws the life as the rings of a tree, one ring for each year. The site keeps each change to the tree, and a member can undo a change.
- **Stories.** A story has a year and the people who are in it. The rings of a person show the years that have stories. A story can have photos, sound recordings and comments.
- **Recipes.** A recipe has the ingredients, the steps and the person whose recipe it is. It can have a photo of the recipe on paper, and it can be part of a story. A page for the kitchen shows the recipe in large type and keeps the screen on.
- **Photos.** Albums with captions and the names of the people in each photo. A member can share one album with a password for people who have no account.
- **Events.** Events with answers and reminders by email. The calendar also shows the birthdays and the wedding anniversaries from the tree. A member can put the calendar in the calendar of a phone.
- **For the family.** A weekly email with the news, a search, the contact details of the members and a tour of the site.
- **For the admin.** The import of a GEDCOM file, an export of all the data, the removed things, and the crest and the colours of the family.
- **On a phone.** Each page fits a phone. A member can put the site on the home screen.

[docs/reference.md](docs/reference.md) says how each part works.

## Run a site

You need a server with Docker, a domain for the family and a mail account that sends the emails of the site.

```sh
git clone https://github.com/Odd-Orbit-Software/fado.git family-site
cd family-site
cp .env.example .env
```

Set the values in `.env`. Then start the site and get the setup link:

```sh
docker compose up -d --build
docker compose logs app | grep "no accounts"
```

[docs/install.md](docs/install.md) has each step, the settings and the other ways to install.

## Documents

| Document                                   | Contents                                                  |
| ------------------------------------------ | --------------------------------------------------------- |
| [docs/install.md](docs/install.md)         | How to install a site, set it up and update it.           |
| [docs/backup.md](docs/backup.md)           | The daily backup, and how to put a backup back.           |
| [docs/deploy.md](docs/deploy.md)           | How GitHub updates your site after each change to `main`. |
| [docs/release.md](docs/release.md)         | The versions, the changelog and the Release workflow.     |
| [docs/reference.md](docs/reference.md)     | How each part of the site works.                          |
| [docs/development.md](docs/development.md) | How to change the code and run the checks.                |
| [changelog.md](changelog.md)               | The changes of each release.                              |

## Work on the code

You need Node 26, pnpm 11 and Docker.

```sh
pnpm install
pnpm dev
```

Open <http://localhost:4300>. Run `pnpm check` before each commit. [docs/development.md](docs/development.md) has the details.
