# Changelog

Each release has a section here. The version in `package.json` selects the
section for the next release. See [docs/release.md](docs/release.md).

## 1.2.0

- **Emails with the look of the site.** Each email now has the tree rings
  and the crest of the family. The sign-in link, the invite and the emails
  about an email address look like the sign-in page. The other emails are
  a letter with the rings from the heart of the tree to the bark. These
  are the emails about events, the weekly email, and the requests for a
  story or a recipe. Each email has one clear button. The text form of
  each email stays.
- The weekly email shows each new thing as a row with its name.

## 1.1.0

- **A wrong link in a family.** A member can remove a link of the tree
  that is not correct, for example a mother that a member added as a
  sister. The page of a person has the link "Remove a link" below the
  family. The two people stay on the tree, and the member can put the link
  back.

## 1.0.0

The first release. One install is the private site of one family, on the
domain of the family.

- **Accounts.** A member signs in with a link in an email. A password is
  optional. Each member can invite relatives. An admin can change the role
  of a member, remove a member and see the invites.
- **The tree.** A drawing of the family, with lines between partners and
  from parents to children. A member can see the whole drawing in the
  width of the page, and touch a part to see its names. People, parents and partners, with a page for
  each person: a photo, the dates, the places, files, and the stories and
  photos that name the person. Each page shows how the person is related
  to you. A member can add dates to a life, for example "Moved to Dublin".
  After the first sign-in, a new member says which person of the tree
  they are. The site keeps a
  history of each change to the tree, and a member can undo a change.
- **Stories.** A story has a year and the people in it. A page of a person
  shows the stories along the years of a life. A story can have photos,
  sound recordings and comments. A member can ask a relative for a story
  by email.
- **Recipes.** The recipes of the family, each with its ingredients, its
  steps and the person whose recipe it is. A recipe can have photos, sound
  recordings and comments, and it can be part of a story. A page for the
  kitchen shows a recipe in large type and keeps the screen on.
- **Photos.** Albums with captions and the names of the people in each
  photo. JPEG, PNG, WebP, GIF, AVIF and HEIC. A member can share one album
  with a password for people outside the family.
- **Events.** Events with replies and reminders by email, birthdays and
  anniversaries from the tree, and an address that puts the calendar of
  the family in a calendar program.
- **For the family.** A weekly email with the news of the site, a search
  for people, stories, recipes, albums and events, contact details of the members,
  and a tour of the site that a member can start again.
- **For the admin.** Import of a GEDCOM file, an export of all the data,
  a page with the removed things, the colours and the crest of the family.
- **On a phone.** The pages fit a phone. A member can put the site on the
  home screen.
- **To run a site.** Docker Compose with the app, PostgreSQL and a backup
  worker. Caddy gets the HTTPS certificate. See `docs/install.md`.
