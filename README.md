# Fado

Fado is a private family site that a family runs on its own domain. It holds the family's photos, tree, history and events. One install serves one family.

The name is provisional. [PRODUCT.md](PRODUCT.md) describes the product.

## Status

The server has accounts, login by email link, optional passwords, invites, the first setup, the crest and the family tree with its change history.

The web front end has the login page, the invite page and the setup page. After the login, a member has a home page, a page for the family members and a page for their own account. An admin also has the site settings.

The family tree has three kinds of page:

- The tree page lists all people, one generation after the other. A year control shows the family as it was in an earlier year. A member can find a person by name and can undo a change.
- The page of a person shows the trunk of that person. A member picks a ring to see what happened in that year. The page also shows the close family and the facts.
- A person can have one picture and a list of files. A file is a PDF document or a picture.
- A form adds a person, adds a parent, a partner or a child of a person, or changes a person. The same form removes a person.

A member can make a person who is on the tree a parent, a partner or a child of a second person. If a person is on the tree two times, a member joins the two entries. An admin cannot lock a person from the pages.

The photo albums have these pages:

- The page of the albums lists each album with its first three photos. The album with the newest photo is first.
- The page of an album shows all its photos. A member adds many photos at one time.
- The page of a photo shows one photo with its caption. A member can change the caption, use the photo as the cover of the album, or remove the photo.
- The share page gives a link and a password for guests. A guest is a person with no account.
- A form makes an album, changes its name and its date, or removes it.

Each member sees each album and can change each album. A member cannot move a photo to a different album and cannot change the order of the photos. A member can say who is in a photo.

The stories are the family history. They have these pages:

- The page of the stories lists each story below the year in which it happened. The oldest year is first.
- The page of a story shows the text. Each linked name goes to the page of the person. A list beside the text shows the people of the story, each with the trunk of the year of the story.
- A form writes a story, changes it, puts an earlier version back, or removes it.

The stories and the tree connect in these places:

- The trunk of a person has a dot on each ring with a story. The year panel of the person shows the stories of the chosen year.
- The page of a person lists the stories that the person is in.
- The year control on the tree page shows the stories of the chosen year.
- On a wide screen, the people of the paragraph that the member reads are in black. The other people of the story are grey.

A story has one date, not a period. A story can have photos. It has no place yet. The stories have no curated reading order yet. An admin cannot lock a story.

The events are the calendar of the family. They have these pages:

- The page of the events shows the events to come, month by month. It also shows the birthdays and the wedding anniversaries from the tree. A member can hide those.
- The page of an event shows the day, the time, the place and the answers of the members. A member answers with one button.
- A form adds an event, changes it or cancels it. The member decides if the family gets an email.

The home page starts with the next event or the next birthday. It then lists the three events after that one.

An event has one day. It has no end time and it does not repeat. A guest cannot see an event.

A new member gets the offer of a tour of the site. The tour opens each place of the site, one step after the other. The member can stop the tour at each step and can start it again from the page "You".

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

## First setup

A site with no accounts must be set up one time. The setup makes the family and the first admin account.

1. Start the server.
2. Find the line in the server log that starts with `This site has no accounts`.
3. Open the link in that line.
4. Type the name of the family, then your name and your email address.
5. Add the family crest, or skip this step. A site with no crest shows the initials of the family.

The link has a secret token. Only a person who can read the server log can set up the site. The server makes a new token each time it starts with no accounts.

### The crest

The crest is a PNG, JPEG or WebP picture of 5 MB or less. The server changes each picture before it stores it:

- A white background becomes clear, so that no box shows around the crest.
- A large picture becomes smaller.
- The stored file is a new WebP file. It keeps no hidden data from the picture that you sent.

## Checks

| Command          | Result                                         |
| ---------------- | ---------------------------------------------- |
| `pnpm lint`      | Biome checks the format and the code rules.    |
| `pnpm format`    | Biome corrects the format.                     |
| `pnpm typecheck` | TypeScript checks each package.                |
| `pnpm test`      | Vitest runs the tests against a test database. |
| `pnpm check`     | Runs the three checks one after the other.     |

Run `pnpm check` before each commit.

## Database changes

1. Change `apps/server/src/db/schema.ts`.
2. Make a migration. Replace `NAME` with a short name for the change:

   ```sh
   pnpm --filter @app/server db:generate --name NAME
   ```

3. Commit the new files in `apps/server/drizzle`. The server applies new migrations when it starts.

## Production

1. Point the DNS of the family domain to the host.
2. Copy `.env.example` to `.env`. Set each value in the file. The `SMTP` values are the mail server that sends the login links and the invites.
3. Start the site:

   ```sh
   docker compose up -d --build
   ```

4. Get the setup link from the log, then open it:

   ```sh
   docker compose logs app | grep "no accounts"
   ```

Caddy gets an HTTPS certificate for the domain. The host must accept connections on ports 80 and 443.

Docker keeps the data in three volumes: `db` (the database), `media` (photos and files) and `caddy-data` (certificates).

## Layout

| Path              | Contents                                             |
| ----------------- | ---------------------------------------------------- |
| `apps/server`     | The Fastify server, the API and the database schema. |
| `apps/web`        | The React front end.                                 |
| `packages/shared` | Code that the server and the front end both use.     |
| `deploy`          | The Caddy configuration.                             |
| `tools`           | Scripts that make assets.                            |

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

## The facts of a couple

The form for the facts of a person lists the partners of the person. Each partner has the plain action "Change". It opens the page of the couple, `/person/<id>/couple/<partner id>`.

- **The facts:** married or partners, the date of the wedding or of the start, and the date that the two parted.
- **The anniversary:** with the full date of a wedding, the family calendar shows the wedding anniversary each year. It does this only while the two are living and did not part.
- **Not a couple:** the page can remove the link between the two people. The two people and their children stay on the tree.
- **Undo:** each change is in the list of changes on the tree page. `tree.setCouple` and `tree.removeCouple` do the work.

## Two entries of one person

A GEDCOM file or two members can put the same person on the tree two times. `tree.mergePeople` in `apps/server/src/features/tree/router.ts` joins the two entries.

- **The entry that stays:** the member opens the form of one entry and chooses the second entry. The first entry stays.
- **Facts:** the entry that stays keeps its facts. An empty fact gets the fact of the second entry. A death in one entry is a death in the two.
- **Family:** the parents, the partners and the children of the second entry go to the entry that stays. A person keeps two birth parents at most.
- **Other things:** the files, the photos and the stories of the second entry go to the entry that stays. So does the link of a member to the person.
- **Not the same person:** the site refuses two people of one line of the family, and two partners.
- **Undo:** one undo makes two entries again, with their facts, their family and their files. The photos and the stories stay with the entry that stayed.

## Pictures and files of people

`apps/server/src/features/media/person.ts` has the routes. Only a member gets a picture or a file, because the tree is private.

- **Picture:** the server accepts JPEG, HEIC, PNG, WebP, GIF, TIFF and AVIF. It makes a new WebP file from the upload, 1400 pixels on the longest side at most. Nothing from the uploaded file stays, so the place of a photo does not stay. An upload can be 12 MB at most.
- **File:** the server keeps the bytes as they are. It finds the type from the first bytes and accepts only PDF, JPEG, HEIC, PNG, WebP, GIF, TIFF and AVIF. An upload can be 25 MB at most. A browser cannot show a TIFF picture, so the member gets it as a download.
- **HEIC:** HEIC is the type of most iPhone photos. The image library of the server cannot read it, so `apps/server/src/features/media/open-image.ts` reads such a picture with a second decoder. The server keeps a HEIC file of a person as a JPEG file, because a browser cannot show HEIC. A HEIC photo of 12 megapixels takes approximately 4 seconds and 500 MB of memory. The server does no other work during that time.
- **Folder:** the bytes are in `person/ID` below the media folder (`MEDIA_DIR`). The name of each file comes from its contents.
- **Undo:** the tree history records each change to a picture or a file. When a member removes a picture or a file, the bytes stay in the media folder, so an undo can put it back. No command removes these bytes yet.

## Photo albums

`apps/server/src/features/albums` has the API. `apps/server/src/features/media/album.ts` has the routes that store and serve the photos.

- **Photo:** the server accepts JPEG, HEIC, PNG, WebP, GIF, TIFF and AVIF. An upload can be 30 MB at most.
- **Two sizes:** the server makes two new WebP files from each upload. The large file is 2400 pixels on the longest side at most. The small file is 640 pixels at most. Nothing from the uploaded file stays, so the place of a photo does not stay.
- **No original:** the server does not keep the uploaded file. A member must keep the original photo in a different place.
- **Folder:** the files are in `album/ID` below the media folder (`MEDIA_DIR`). The name of each file comes from its contents.
- **Remove:** when a member removes a photo or an album, the rows and the files stay. The page then shows a button that puts it back. No command removes these rows and files yet.
- **People:** on the page of a photo, a member says which people of the tree are in the photo. The page of each of those people then shows the photo. This works for a photo of an album and for a photo of a story. The table `photo_person` keeps the id of a person with no database link, as a story does. A guest does not get the people of a photo.

### Albums for guests

A member can share one album with people who have no account.

- **Link:** the address is `PUBLIC_URL/shared/TOKEN`. The token is 22 random characters.
- **Password:** the site makes the password from three common words, for example `lantern-otter-plum`. A member cannot choose the password. Thus a member cannot use a password from a different place.
- **Readable:** the database keeps the password as text. Each member can read the link and the password again on the share page.
- **What a guest sees:** the name of the family, the crest, the name and the date of the album, the photos and the captions. A guest does not see the names of members, and cannot change the album.
- **Session:** after the correct password, the browser of the guest gets a cookie that opens this album for 30 days.
- **Attempts:** one client address can try 10 passwords for one album in 15 minutes.
- **New password:** each guest must type the new password. The link stays the same.
- **Stop:** when a member stops the sharing, the link stops immediately. The same link never works again.

## Stories

`packages/shared/src/story.ts` has the format of a story and the code that finds names. `apps/server/src/features/stories` has the API.

- **Text:** the text of a story is plain text. An empty line starts a new paragraph. The form is one text field, because each member must be able to use it on a phone.
- **Linked names:** a story keeps a list of names and the person of each name, for example “Granny” and the id of a person. The page of the story makes a link of each place where a linked name is in the text as whole words.
- **Questions:** the form finds the names of people on the tree in the text. A name is the first name or the name that the family uses, with or without a family name. The form asks the member who each name is. It makes a link only after the member answers.
- **Words for relatives:** the form also finds the words that a writer uses in place of a name. Examples are “Mam”, “Dad”, “Granny”, “Grandad”, “Auntie” and “Uncle”. The answers to such a question are the relatives of the member who wrote the story first. If the tree does not have that relative, the form does not ask.
- **Other relatives:** some words are a relative of the writer only after “my” or “our”. Examples are “my brother”, “my older sister”, “my wife”, “our son”, “my cousin” and “my niece”.
- **Longer words:** the form knows “great-granny”, “grand-aunt”, “stepmother”, “half-brother” and “mother-in-law”.
- **Not the writer:** the form does not ask about “his mam”, “Tom's dad” or “Father Murphy”.
- **Title and name:** “Granny Peg” and “Uncle Joe” are questions about Peg and about Joe.
- **List of words:** `KIN_WORDS` in `packages/shared/src/story.ts` has the words. They are English and Irish words, and the usual words of some other languages.
- **Order of the answers:** the first person in a question is a person who is already in the story. The next people were alive in the year of the story.
- **Not a person:** when the member says that a word is not a person, the story keeps the word. The form does not ask about it again.
- **Other people:** a member can add a person whose name is not in the text. A member can also link a name that the form did not find.
- **Removed person:** a story keeps the id of a person with no database link. If a member removes the person, the name in the text is plain text. If a member puts the person back, the link comes back.
- **Versions:** the server keeps the story as it was before each change. A member can put an earlier version back. The story of that moment then becomes a version too.
- **Remove:** when a member removes a story, the rows stay. The form then shows a button that puts it back.
- **Photos:** each member can add photos to a story. A photo is in an album or with a story, never both. The server makes the two sizes as for a photo of an album. A change of the text does not change the photos, and the versions do not include them. A guest never gets a photo of a story.
- **Text that is not saved:** the browser keeps the text of the form in its local storage until the member saves or goes back. Thus a closed page does not lose the text.

## Events

`packages/shared/src/event.ts` has the format of an event and the code that makes the calendar. `apps/server/src/features/events` has the API, the reminders and the calendar file.

- **Day and time:** an event has a day and, if the member gives one, a start time. They are the day and the time on the clocks at the place of the event. They have no time zone.
- **Answers:** each member can say "I'm going" or "Can't make it", and can change the answer. The member who adds an event gets the answer "I'm going". Each member sees the answers of the others.
- **Calendar of the family:** the page of the events adds the birthdays of the living people for the next 12 months. It also adds the wedding anniversaries of the couples who are married and living. The tree must know the full date.
- **Emails:** the server can send four emails about an event: for a new event, for a change, for a cancelled event, and a reminder. The form has a box for each of the first three. The form ticks the box for a new event. The member who does the action gets no email.
- **Reminder:** the server sends one reminder for each event, two days before the day or one day before it. A member who answered "Can't make it" gets no reminder. An event that a member added in its last three days gets no reminder.
- **When the reminder goes:** the server looks for reminders when it starts and then each hour. It sends none before 08:00 on the clock of the server. In the container that clock is UTC.
- **No emails:** a member can stop the emails about events on the page "You".
- **After the answer:** the server sends the emails after it answers the member, so the form does not wait. A problem goes to the server log.
- **Calendar file:** `/api/events/<id>/calendar.ics` gives an event as a calendar file for the calendar of a phone or a computer. Only a member gets it. An event with a start time is one hour long in the file.
- **Cancel:** when a member cancels an event, the row and the answers stay. The form then shows a button that puts the event back.

## Members

`apps/server/src/features/family/router.ts` and `apps/server/src/features/auth/router.ts` have the procedures.

- **A member sees:** the name and the role of each member, and the contact details that the member gives.
- **Contact details:** on the page "You", a member gives a phone number and an address. The member can also show the email address to the family. Each part can stay empty. Only members see these details. A guest of a shared album does not see them.
- **An admin sees:** also the email address of each member. An admin opens a member to change the account.
- **Own email address:** a member types a new address on the page "You". The site sends a link to the new address. The address changes when the member opens the link. The old address then gets one email that says so.
- **Email address by an admin:** an admin can change the address of a member who cannot use the old address. The site sends no link. The login links to the old address stop.
- **Admin:** an admin makes a member an admin, or an admin a member. The site always keeps one admin.
- **Remove:** an admin removes the account of a different member. The sessions of that member stop. The photos, the stories and the changes of the member stay on the site with no name.

## A question for a story

A member can ask a second member for a story of a person. `story.ask` in `apps/server/src/features/stories/router.ts` sends the email.

- **Where:** the page of a person has two links. One is below the chosen year of the trunk, and it asks about that year. The other is below the stories of the person.
- **The form:** the member chooses a member, and can give a year and a question.
- **The email:** it has the question and one link. The link opens the form for a story, with the person and the year in it.
- **Sign-in:** if the member who gets the email is not signed in, the site notes the page of the link. After the sign-in, also in a different tab, that page opens. The note is good for 60 minutes. Each link from an email works this way.
- **Limit:** one member can send 20 questions in one hour.

## Recordings

A story can have sound recordings, for example a grandmother who tells the story. The code is in `apps/server/src/features/media/recording.ts` and `apps/web/src/features/stories/Recordings.tsx`.

- **Add:** a member records with the microphone of the phone or computer, or chooses a sound file. Then the member says what the recording is.
- **Types:** M4A, MP3, WAV, Ogg, WebM and AAC. The server finds the type from the first bytes of the file. It keeps the file as it is.
- **Size:** 30 MB at most. That is about 30 minutes of speech from a phone.
- **Play:** the page has its own small player: a button, a line and the time. The server sends parts of the file (`Range` requests), so the member can go to a later point.
- **Who:** only members get a recording. A guest of a shared album gets none.
- **Remove:** a member removes a recording and can put it back. An admin deletes it for ever on the page of the removed things.
- **Export:** each recording is in the folder of its story.

## The family calendar in a calendar program

A member can put the family calendar in the calendar of a phone or of a computer. The code is in `apps/server/src/features/events/feed.ts` and `apps/web/src/features/events/FeedPage.tsx`.

- **The address:** the page `/events/calendar` makes an address for the member, for example `https://your-family.example/api/calendar/<secret>.ics`. A calendar program reads the address a few times each day.
- **What the file has:** the events from one year before today, the birthdays of the living people and the wedding anniversaries of the living couples. A birthday comes each year. It is in the file only when the tree knows the day of birth.
- **No sign-in:** a calendar program cannot sign in. The secret part of the address is the key. A person who has the address can read the events and the birthdays.
- **A new address:** the member can make a new address or stop the address. The old address stops immediately.
- **The log:** the server writes `[secret]` in its log in place of the secret part.

## The site on the home screen of a phone

A member can put the site on the home screen of a phone. The site then opens as an app. The code is in `apps/server/src/features/install/` and `apps/web/src/lib/install.ts`.

- **The manifest:** `/api/app/manifest.webmanifest` has the name of the family and a short name. "The McKinney Family" gives the short name "McKinney".
- **The icons:** the server draws the crest on a white square, as PNG pictures of 64, 180, 192 and 512 pixels. An install with no crest gets rings, with one ring in gold. The same icon is the icon of the browser tab.
- **The page of the member:** the section "The site on your phone" has a button when the browser can ask the member. For other browsers it gives the steps for an iPhone and for an Android phone.
- **No offline use:** the site has no service worker. It needs a connection.

## Comments

A member writes a comment on a photo or on a story. `apps/server/src/features/comments/router.ts` has the procedures.

- **Text:** a comment is plain text of 2,000 characters at most. It keeps the lines that the member typed.
- **Remove:** the member who wrote a comment removes it. An admin can remove each comment. The site does not keep a removed comment.
- **Guests:** a guest of a shared album does not see the comments.
- **Weekly email:** the weekly email says who wrote comments, and on which story or photo.

## Search

The frame of each page has a link to the search. `apps/server/src/features/search/router.ts` has the one procedure.

- **People:** the search looks in each name of a person.
- **Stories:** it looks in the title and in the text.
- **Albums and photos:** it looks in the name of an album and in the caption of a photo.
- **Events:** it looks in the title, the place and the details.
- **Words:** each word of the member must be there. A word has two letters or more.
- **Accents:** "sean" finds "Seán". The server compares the text with small letters and no accents.
- **Results:** eight of each kind at most. A removed thing is not in the results.
- **Back:** the page keeps the words in the tab of the browser. When the member comes back from a result, the results are there.

## Weekly email

`apps/server/src/features/digest/digest.ts` sends one email each week. The server looks one time each hour, together with the reminders for the events.

- **When:** on Sunday, after 08:00 on the clock of the server. The clock of the container is UTC.
- **What:** the photos that members added to albums, the new stories, the new people on the tree and the new members. The email also lists the events of the next seven days.
- **Not their own work:** a member does not read about their own work. A member with nothing to read gets no email.
- **No news, no email:** in a week with nothing new, the server sends no email.
- **Stop:** a member stops the weekly email on the page "You".

## Removed things

When a member removes an album, a photo, a story or an event, the site keeps the rows and the files. `apps/server/src/features/bin/router.ts` gives the removed things to an admin.

- **Put back:** the thing is on the site again. A photo that a member removed before its album stays removed when the album comes back.
- **Delete for ever:** the site deletes the rows and the files. Nobody can put the thing back. Only a removed thing can go this way.
- **No time limit:** the site does not delete a removed thing by itself.
- **People:** a removed person of the tree is not here. The history of the tree puts a person back.

## GEDCOM files

GEDCOM is the file format that programs for genealogy use to give a family tree to a different program. `packages/shared/src/gedcom.ts` reads and writes version 5.5.1. `apps/server/src/features/archive/gedcom.ts` has the routes.

- **What the site reads:** the names, the sex, the birth, the death, the parents and the couples. The site ignores the other facts of a file, for example the sources and the notes.
- **Dates:** the site keeps a year, a year and a month, or a full date. It does not keep the words "about", "before" and "between" of a GEDCOM date. From "between 1900 and 1905" it keeps 1900.
- **Living:** a person with a death in the file is not living. A person with no death is not living if the birth was more than 110 years ago. The same is true if a child was born more than 85 years ago.
- **Check first:** an admin chooses the file in the site settings. The site says what the file has. The tree changes only after the admin agrees.
- **Undo:** the import is one action in the history of the tree. One undo removes all its people.
- **No merge:** the site does not look for a person who is in the file and also on the tree.
- **Characters:** the site reads UTF-8, UTF-16 and ANSI files. In an ANSEL file, the letters with accents can be wrong. The site tells the admin.
- **Out:** `/api/tree/gedcom` gives the tree as a GEDCOM file to each member.

## Export

`/api/export` gives an admin all the data of the family as one ZIP file. `apps/server/src/features/archive/export.ts` makes it.

- **For people:** the file has `family-tree.ged` and three kinds of folder. Each album has a folder with its photos. Each story has a folder with its text and its photos. Each person with a picture or files has a folder. The names of the folders are the names that the family gave.
- **For programs:** the folder `data` has the same data as JSON files.
- **Not in the file:** the passwords, the sessions, the history of the tree, the earlier versions of the stories and the things that members removed.
- **Photos:** the file has the large copy of each photo. The site did not keep the original files.
- **Not a backup:** the site cannot read an export again. Use the backup commands of the install guide to move a site or to get it back.

## Tour of the site

`apps/web/src/features/tour/Tour.tsx` has the steps of the tour and its guide. The guide is a bar at the bottom of the screen. It does not cover the page with a layer, so the member can use each page while the tour is open.

- **Steps:** each step opens one real page. The pages are the home page, the tree, the page of a person, the photos, the stories, the events and the page "You".
- **Person:** the page of a person is the page of the member. If the tree does not know the member, it is the first person of the tree. If the tree is empty, the tour has no such step.
- **Offer:** the server keeps the time when a member finished or stopped the tour, in `account.tour_done_at`. A member who has no such time gets the offer after sign-in.
- **Open step:** the tab of the browser keeps the open step in its session storage. Thus a reload keeps the step, and a new visit starts with no open tour.
- **To add a step:** add an entry to `tourSteps`. Keep its text at 100 characters or fewer, because the guide must stay small on a phone. A test makes sure of that limit.

## Typefaces

The site uses two typefaces with the SIL Open Font License. The files are in `apps/web/src/assets/fonts`, and `apps/web/src/styles/base.css` declares them.

| Typeface     | Use                          |
| ------------ | ---------------------------- |
| Brygada 1918 | Names, titles and stories.   |
| Commissioner | Controls and all other text. |

The files are from the `@fontsource-variable` packages, version 5.3.1. Each typeface has a file for Latin letters and a file for more Latin letters, for example for Polish and Vietnamese names.
