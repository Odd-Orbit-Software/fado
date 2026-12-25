# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Claude recommended this stack. The owner accepted it on 2026-12-23.

- **Language:** TypeScript for the front end, the server and a shared package.
- **Front end:** React 19 and Vite.
- **Server:** Node with Fastify. The front end and the server use one typed API definition.
- **Shared package:** data schemas, relationship logic and the story document format.
- **Database:** PostgreSQL. Background jobs (email, thumbnails, reminders) use the database. The stack has no Redis.
- **Story editor:** one plain text field. The first plan named Tiptap. The owner accepted the plain field on 2026-12-24: "thats honestly a fine thing, we can maybe later attach photos to the stories after". The site asks who each name in the text is. It also asks about the words for the relatives of the writer, such as "Mam" and "my brother". The owner asked for that on 2026-12-24.
- **Deployment:** one `docker compose` file. Caddy supplies HTTPS for the family domain.
- **Email:** the app sends email through SMTP. The SMTP settings are in the configuration. Each email has the look of the family site: the tree rings and the crest.

The owner has little experience of TypeScript on the server. Review this choice after the first milestone (accounts, invites and the login page).

## Users

One family uses one install. There are three types of user.

- **Members:** family members of all ages. Many have little technical skill. A member opens an invite link on a phone. A member looks at photos, reads stories, explores the tree and adds what they know.
- **Admin:** the member who starts the family's install. The admin sets the family name and the crest, and invites the first members. An admin who self-hosts is technical. An admin who pays for hosting is possibly not technical.
- **Guests:** people outside the family. A guest opens one photo album with a link and a password. A guest sees that album only.

## Product Purpose

Fado gives one family a private place on its own domain for its photos, its tree, its history and its events.

Success has two parts:

1. A relative with little technical skill adds a photo, a memory or a person without help.
2. A member moves from a person on the tree to the stories and photos of that person, and back, in one step.

## Positioning

- **The tree and the history are one linked thing.** Other products keep a family tree and a family history apart. Fado connects them in four ways (see Capabilities).
- **One family, one install, one domain.** A family self-hosts Fado or pays for hosting. The software is the same in both cases. Each family's data stays apart from all other families.

## Operating Context

- Members use a phone first. The tree and the editor use the full width of a larger screen when one is available.
- A member arrives through an invite email from another member.
- The first run is a setup sequence: family name, crest, first admin account, then "add yourself, then your parents".
- An install runs on a home server or a VPS. The owner's install will run on a VPS, on the domain of the owner's family. It will send email through the mail account of the owner.
- The product home page is `fado.oddorbit.software` for now.
- Development uses seed data: a fictional family of approximately five generations and 60 people, with stories, albums and events.

## Capabilities and Constraints

### First version

The owner delegated this selection to Claude on 2026-12-23.

- Accounts and invites. Any member can invite another family member. An account needs an email and a name. A picture is optional.
- Login by email link. The member types an email address and Fado sends a login link. A member can also set a password in the account settings.
- A login page that shows the family crest.
- A new member says which person of the tree they are, directly after the first sign-in. The site lists the people with the name of the member. A member who is not on the tree adds their own entry.
- Photo albums. All members see all albums. A member can share one album with guests through a link and a password.
- A family tree. The tree page shows the family as a drawing, with lines between partners and from parents to children. Each person on the tree opens an info screen with a picture, files and facts.
- Dates in the life of a person that a member adds, for example "Moved to Dublin". They are in the years of the life, with the births, the weddings and the deaths from the tree.
- Stories that make the family history. Each member can add photos to a story.
- Family recipes. A recipe can be the recipe of one person on the tree, and it can be part of a story. A page for the kitchen shows a recipe in large type and keeps the screen on. The owner asked for the recipes on 2026-12-24. They are in the place "Stories" of the menu, because the menu has five places.
- Events. A member creates an event and Fado notifies the family by email.
- Birthdays and anniversaries from the tree go into the events.
- A member answers an event with one button. The server sends a reminder two days before an event. A member can stop the emails about events.
- Members tag people in photos. The info screen of a person collects those photos.
- A walkthrough that shows how to use the site. A member can skip it and can run it again. It is one tour of seven steps. Each step opens a real page, and a bar at the bottom of the screen says what the page is for.
- An admin looks after the members: the admin changes an email address, makes a second admin and removes an account. A member changes their own email address with a link to the new address.
- An admin sees the things that members removed. The admin puts one back or deletes it for ever.
- One email each week tells a member what the other members put on the site. A member can stop it.
- A member links two people who are on the tree, and joins two entries of the same person.
- A search finds a name or a word in the people, the stories, the recipes, the albums, the photos and the events.
- Members write comments on photos, on stories and on recipes.
- A member asks a second member for a story of a person, also from a ring of the trunk. The email has one link to the form.
- Sound recordings with a story: a member records a relative, or adds a sound file.
- The family calendar in the calendar of a phone: each member gets a private address for a calendar program.
- The facts of a couple: married or partners, the date of the wedding, and the date that the two parted.
- The site on the home screen of a phone, with the crest as the icon.
- Contact details: each member can give a phone number and an address, and can show the email address. The list of members is the address book of the family.
- A full export of the family's data.
- An optional GEDCOM import. An install can also start empty.

### The four tree-and-history links

1. **Time slider.** A year control on the tree shows who was alive in that year. The stories follow the same timeline.
2. **Stories light the tree.** A small tree beside a story highlights the people in the paragraph that the member reads.
3. **Your view.** Fado shows each person relative to the member who looks, for example "your grandmother's sister".
4. **Name linking that asks.** The editor finds names and nicknames in the text and suggests a person. If more than one person matches, the editor asks the member to choose. The editor never links a name without the member's approval. A member can always link a name manually.

### Planned after the first version

- "Walk the line": a guided path from an ancestor to the member, one generation at a time.
- "I remember" notes: a short memory or a voice recording on a person.
- "On this day" on the home page.
- "Who is this?" for photos of people that nobody identified.
- Family recipes linked to a person.
- A map of the places where the family lived.

### Rules

- A person on the tree is not an account. A person can be alive or dead. One account can link to one person.
- The tree stores people, partnerships and parent-child links. This model must support second marriages, adoption and step-families.
- Every member can add to and change the tree and the stories. Fado records each change. A member can undo a change. An admin can lock a person or a story.
- Fado is strictly private. Only members see the tree, the stories, the events and the people. Guests reach only the login page and the albums that a member shared with a password.
- A story is a short piece with a date or a period, the people in it, and optionally a place and photos. Fado shows stories in three ways: "The Book" (a curated reading order with chapters), by person, and by time.

### Terms

- **Person:** one individual on the tree.
- **Account:** the login of one member.
- **Member:** a family member with an account.
- **Admin:** a member who manages the install.
- **Guest:** a person outside the family who opens a shared album.
- **Story:** one piece of the family history.
- **The Book:** the curated reading order of the stories.
- **Crest:** the family's coat of arms image.

### Open decisions

- The product name is provisional (see Brand Commitments).
- Languages other than English are not decided.
- The price and the method of paid hosting are not decided.

## Brand Commitments

- **Name:** Fado, from the Irish "fadó" ("long ago"), the words that start an Irish story. The owner said on 2026-12-23 that the name can change. Keep the name in one configuration value.
- **Origin:** the product has an Irish origin and a global audience. Names and words must be easy to say and to spell for people outside Ireland.
- **Crest:** each family supplies its own crest. The login page shows it.
- **No crest:** the owner decided on 2026-12-23 that a family with no crest shows its initials at the heart of the rings. It shows 3 letters at most.
- **Wide screens:** the owner decided on 2026-12-23 that a wide screen shows the form beside the tree, not inside it. On such a screen the trunk is larger than the screen and runs past the left side, the top and the bottom. The owner chose this layout ("B: past the edges") and not a full trunk with white space around it.
- **Rings on wide screens:** the owner decided on 2026-12-23 that the trunk for wide screens has "no merging lines, or very minimal ones". A script computes that trunk. The owner saw it on 2026-12-23 and asked for one change: "just keep the year markers going in a straight line even if its off the screen".
- **Tablets held upright:** the owner decided on 2026-12-23 that these screens keep the form inside the trunk, with "What's inside" below the first screen.
- **One look for all families:** all families have the same layout and the same two typefaces. The crest, the family name and two colours change between families. The server takes the two colours from the crest: a deep colour and a bright colour. A family with no crest gets leaf green and gold.
- **A ring is a year:** the owner decided on 2026-12-23 to keep "the tree ring motif" and to give up the earlier looks. The owner said that those looks were "too mishmashy" and "a bit child like". From two full mock-ups the owner chose "One ring for every year". The site draws a person as the cross-section of a tree, with one ring for each year of the life. A heavier ring marks each ten years. A gold ring outside the bark is the year that the next birthday completes.
- **Colour has two jobs:** the deep colour is for an action and for the open page. The bright colour is for now: the gold ring. Black line on a white page does all other work.
- **Typefaces:** Brygada 1918 for names, titles and stories. Commissioner for controls and short text. The site serves both from its own files.
- **Usual controls:** the menu, the buttons and the fields are the usual ones. The trunk is the one unusual thing on a page.
- **Look:** the owner wants "clean looks, but with a distinct feel". The owner described it as a mix between a tech product and a genealogy site.
- **Ease of use:** the owner requires that less technical family members can use the site and the editor without help.

## Evidence on Hand

- The crest of the owner's family is not part of the product and is not in the repository. The owner keeps it in `.impeccable/reference/`, which Git ignores. The page previews use a sample crest, `apps/web/src/assets/plates/crest.png`.
- The owner possibly has a GEDCOM file from Ancestry. The owner did not find it yet.
- There are no real photos, stories, testimonials or user numbers. Do not invent them. Use the fictional seed family, and show clearly that it is fictional.

## Product Principles

1. **The least technical relative comes first.** If a choice helps an expert and confuses a grandparent, the grandparent wins.
2. **People and stories are one thing.** Each screen about a person leads to that person's stories and photos. Each story leads back to its people.
3. **Ask, do not guess.** Fado suggests links and matches. A member approves them.
4. **Each contribution is safe.** Fado records and can undo each change, so a member is not afraid to add something.
5. **The family owns its archive.** The data is private by default, and the family can export all of it.

## Accessibility & Inclusion

Members are of all ages. They include older relatives with little technical skill, and they use a phone first. The owner did not choose a formal accessibility standard.
