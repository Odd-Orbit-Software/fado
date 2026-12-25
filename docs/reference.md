# How each part of the site works

This document says what each part of the site does, and where its code is. It is for the person who runs a site and for a person who changes the code.

- To run a site, read [install.md](install.md).
- To change the code, read [development.md](development.md).
- [PRODUCT.md](../PRODUCT.md) says who the site is for and why.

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

## The drawing of the tree

The tree page, `/tree`, shows the family as a drawing. Each person is a small trunk with the name. A line joins two partners. Lines go down from the parents to each child.

- **One drawing, one start:** a drawing starts from one person. The partners and the descendants of that person are below, one generation in each row. The ancestors of that person are above. A person is in a drawing one time only.
- **The first drawing:** it starts from the ancestor of the member who has the most descendants. A member who is not on the tree gets the largest family.
- **A different drawing:** `/tree/from/<id>` starts from the person with that id. The page of a person has the link "Show this family as a drawing". The links below a drawing open the other families of the tree and the ancestors of the member.
- **The heavy line:** it goes from the first people of the drawing down to the member.
- **The short line with a ring:** it is above a partner who has parents on the tree, when the drawing does not show those parents. It opens the drawing of that partner.
- **People who are not in a drawing:** the page gives their number. The lists, `/tree/list`, show all the people of the tree, one list for each generation.
- **The year control:** for an earlier year, the drawing shows only the people who were born. Each trunk is as large as in that year.
- **Find a person:** the people with a different name become faint, and the first person with the name comes into view.
- **A wide drawing:** the drawing moves to the side. Use a finger, the scroll bar, or a drag with the mouse.
- **The whole drawing:** above a wide drawing is the button "Show the whole drawing". The drawing then has the width of the page. Each person is a small trunk with no name. The trunk of the member is black.
- **From the whole drawing to a part:** a touch or a click on the whole drawing shows the names again. That part of the drawing is then in the middle. The button "Show the names" goes back to the first people.
- **The whole drawing with the keys:** each small trunk is a link, as in the drawing with the names. The Enter key opens the page of the person.
- **The whole drawing with the other controls:** the year control and the field "Find a person" work as in the drawing with the names. Thus a member can see where a person is in the family.
- **Limits:** a drawing shows two parents of a person at most, the birth parents first. A person who is in two places of a family, such as two cousins who are a couple, is in one place only. The drawing has two sizes only: with the names and whole.
- **Code:** `packages/shared/src/chart.ts` gives the place of each person and each line. It has no code for the screen. `apps/web/src/features/tree/TreeDrawing.tsx` draws the result.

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

## A link of the family that is not correct

A member can add a link that is not correct, for example the mother of a person as a sister. The page of a person has the link "Remove a link" below the family. It opens the page `/person/<id>/family`.

- **The page:** it shows the parents, the partners, the children, and the brothers and sisters of the person. Each row has the button "Remove the link". The page asks one time before it removes the link.
- **The people stay:** the page removes only the link. The two people stay on the tree. The member then adds the correct link with "Add a parent", "Add a partner" or "Add a child". The form has the list "Is the parent on the tree already?".
- **A brother or a sister:** the tree has no link between two siblings. It finds them from the parents. Thus the page removes the brother or the sister from the children of the parents that the two people have together. The row says which parents.
- **Undo:** after the removal, the page shows the button "Put the link back". Each removal is also in the history of the tree.
- **Locked person:** only an admin removes a link of a locked person.
- **Procedures:** `tree.removeParents` removes one child from one parent or more as one change. `tree.removeCouple` removes the link between two partners.

## Dates in the life of a person

The page of a person has the list "The years of". The tree gives most of its lines: the birth, the wedding, the births of children and grandchildren, and the deaths. A member adds the other dates, for example "Moved to Dublin" or "Finished college". The table is `person_milestone`. The procedures are `tree.addMilestone`, `tree.updateMilestone` and `tree.removeMilestone`.

- **A date:** a year, a year and a month, or a full date. The text has 200 characters at most.
- **Where:** the link "Add a date" is below the list. A date that a member added has the link "Change" in its row. The form to change a date also removes it.
- **On the trunk:** the date is with the other dates of its year, below the year control.
- **No year of birth:** the page shows the dates that members added also when the tree does not know the birth.
- **History:** each change is in the history of the tree, and a member can undo it. When a member removes a person and then puts the person back, the dates come back too.
- **Two entries of one person:** the dates of the two entries go to the entry that stays.
- **Locked person:** only an admin changes the dates of a locked person.
- **Export:** each person in `data/people.json` has the list `dates`.
- **Not there:** the search does not look in the dates. A GEDCOM file from the site does not have them, and the import of a GEDCOM file does not read such dates.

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
- **Photos:** each member can add photos to a story. A photo is in an album, with a story or with a recipe: in one of the three only. The server makes the two sizes as for a photo of an album. A change of the text does not change the photos, and the versions do not include them. A guest never gets a photo of a story.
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

## A member on the tree

An account and a person of the tree are two things. A member says which person they are. `account.person_id` keeps the answer, and `tree.setMe` in `apps/server/src/features/tree/router.ts` changes it. The page is `/you/tree`, in `apps/web/src/features/you/WhoPage.tsx`.

- **What the link does:** the site shows each person as a relative of the member, for example "Your grandmother". The drawing has a heavy line down to the member. The form for a story knows who "Mam" and "Granny" are.
- **A new member:** after the first sign-in, the site opens `/you/tree` before the home page. It does this one time, and only if the tree has people. The offer of the tour comes after the answer.
- **People with your name:** the page lists the living people of the tree who have the first name and the family name of the account. The family name at birth and the name that the family uses also count. If no person has the two names, the page lists the people with the first name.
- **Two people with one name:** each row has the year of birth and the first names of the parents.
- **A different person:** the member types a name, and the page lists the living people with that name. Accents and capital letters do not count.
- **Not on the tree:** the button "Add yourself to the tree" opens `/tree/add/me`. The form has the names of the account in it. The site adds the person and links the member to that person.
- **Later:** the member can leave the page. The home page, the tree page and the page "You" then have a link to it. The page of each person also has the button "This is me".
- **Change:** on `/you/tree`, a member who has a link sees the person and the button "This is not me".
- **No check:** the site does not check the answer. Two members can say that they are the same person.

## Recipes

A recipe is a thing of its own, not a story. `packages/shared/src/recipe.ts` has the format. `apps/server/src/features/recipes` has the API. `apps/web/src/features/recipes` has the pages.

- **Where:** the recipes are in the place "Stories" of the menu. The page of the stories has a link to the recipes, and the page of the recipes has a link to the stories. The addresses start with `/recipes`.
- **What a recipe has:** a name, the ingredients, the steps, how much it makes, and a text about the recipe. Only the name, one ingredient and one step are necessary.
- **Whose recipe:** a recipe can be the recipe of one person on the tree. The page of that person then lists it below "Recipes of". A recipe keeps the id of the person with no database link, as a story does.
- **The list:** each recipe is below the person whose recipe it is. The oldest person is first. The recipes of no one person are last.
- **The form:** the member types one ingredient on each line and one step on each line. The form removes a sign or a number at the start of a line, for example "-" and "2.". An amount stays: "2 eggs" is an ingredient. A recipe can have 80 ingredients and 80 steps.
- **The page for the kitchen:** the button "Cook this recipe" opens the recipe in large type. The member touches an ingredient or a step to tick it. The first step with no tick has a line beside it. The ticks stay in the tab of the browser until the recipe changes.
- **The screen stays on:** the page for the kitchen asks the browser to keep the screen on (the Screen Wake Lock API). If the browser refuses, the page works as each other page.
- **Photos, recordings and comments:** a recipe has them as a story has them. A photo of the recipe on paper keeps the handwriting. A photo is in an album, with a story or with a recipe: in one of the three only.
- **Stories:** a member makes a recipe part of a story, from the page of the recipe or from the page of the story. Each of the two pages then has a link to the other. A recipe can be part of many stories.
- **Versions and remove:** the server keeps a recipe as it was before each change, and a member can put a version back. A removed recipe stays in the database until an admin deletes it for ever.
- **A question for a recipe:** a member asks a second member for a recipe, with or without a person. `recipe.ask` sends an email with one link to the form. The limit of 20 questions in one hour is for the stories and the recipes together.
- **Two entries of one person:** a member can join two entries of one person. The recipes of the two are then the recipes of the person who stays.
- **Not there on purpose:** the site does not change the amounts for more people and does not change units. It does not read a recipe from a different site.

## A question for a story

A member can ask a second member for a story of a person. `story.ask` in `apps/server/src/features/stories/router.ts` sends the email.

- **Where:** the page of a person has two links. One is below the chosen year of the trunk, and it asks about that year. The other is below the stories of the person.
- **The form:** the member chooses a member, and can give a year and a question.
- **The email:** it has the question and one link. The link opens the form for a story, with the person and the year in it.
- **Sign-in:** if the member who gets the email is not signed in, the site notes the page of the link. After the sign-in, also in a different tab, that page opens. The note is good for 60 minutes. Each link from an email works this way.
- **Limit:** one member can send 20 questions in one hour.

## Recordings

A story or a recipe can have sound recordings, for example a grandmother who tells the story. The code is in `apps/server/src/features/media/recording.ts` and `apps/web/src/features/stories/Recordings.tsx`.

- **Add:** a member records with the microphone of the phone or computer, or chooses a sound file. Then the member says what the recording is.
- **Types:** M4A, MP3, WAV, Ogg, WebM and AAC. The server finds the type from the first bytes of the file. It keeps the file as it is.
- **Size:** 30 MB at most. That is about 30 minutes of speech from a phone.
- **Play:** the page has its own small player: a button, a line and the time. The server sends parts of the file (`Range` requests), so the member can go to a later point.
- **Who:** only members get a recording. A guest of a shared album gets none.
- **Remove:** a member removes a recording and can put it back. An admin deletes it for ever on the page of the removed things.
- **Export:** each recording is in the folder of its story or of its recipe.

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

A member writes a comment on a photo, on a story or on a recipe. `apps/server/src/features/comments/router.ts` has the procedures.

- **Text:** a comment is plain text of 2,000 characters at most. It keeps the lines that the member typed.
- **Remove:** the member who wrote a comment removes it. An admin can remove each comment. The site does not keep a removed comment.
- **Guests:** a guest of a shared album does not see the comments.
- **Weekly email:** the weekly email says who wrote comments, and on which story, recipe or photo.

## Search

The frame of each page has a link to the search. `apps/server/src/features/search/router.ts` has the one procedure.

- **People:** the search looks in each name of a person.
- **Stories:** it looks in the title and in the text.
- **Recipes:** it looks in the name, the ingredients, the steps and the text about the recipe.
- **Albums and photos:** it looks in the name of an album and in the caption of a photo.
- **Events:** it looks in the title, the place and the details.
- **Words:** each word of the member must be there. A word has two letters or more.
- **Accents:** "sean" finds "Seán". The server compares the text with small letters and no accents.
- **Results:** eight of each kind at most. A removed thing is not in the results.
- **Back:** the page keeps the words in the tab of the browser. When the member comes back from a result, the results are there.

## Weekly email

`apps/server/src/features/digest/digest.ts` sends one email each week. The server looks one time each hour, together with the reminders for the events.

- **When:** on Sunday, after 08:00 on the clock of the server. The clock of the container is UTC.
- **What:** the photos that members added to albums, the new stories, the new recipes, the new people on the tree and the new members. The email also lists the events of the next seven days.
- **Not their own work:** a member does not read about their own work. A member with nothing to read gets no email.
- **No news, no email:** in a week with nothing new, the server sends no email.
- **Stop:** a member stops the weekly email on the page "You".

## The look of the emails

Each email of the site has two forms: text with no HTML, and HTML with the look of the family site. A mail program shows the HTML form when it can. The code is in `apps/server/src/mail`.

| Look      | Emails                                                                                              | What it is                                                                                                                                      |
| --------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| The heart | The sign-in link, the invite, the link for a new email address and the notice of a changed address. | The sign-in page as an email: the crest at the heart of the rings, centred words and a black button.                                            |
| The core  | The emails about events, the weekly email and the requests for a story or a recipe.                 | A letter. At the top is the strip from the heart of the tree to the bark, with the years below it. The button has the deep colour of the crest. |

- **The crest:** the picture at the top shows the crest of the family. A family with no crest gets its initials, as on the sign-in page. If the tool has no picture of a letter, the heart has a black dot.
- **The years:** the strip has the years 1900, 1950 and 2000. The bark has the present year.
- **The picture is in the email:** the server puts the picture in each email. Thus a mail program shows it with no request to the site, and the site does not learn who opened an email. A picture is 20 to 100 KB.
- **Typefaces:** some mail programs get the two typefaces of the site from the address `/fonts` of the site, for example Apple Mail. The other mail programs show Georgia and a system typeface.
- **The button:** each email has one button at most. The address of the button is also text at the end of the email, for a mail program that shows no button.
- **Dark mode:** the emails ask for the light look. Some mail programs make the page dark and keep the picture white.
- **If the picture fails:** the server sends the email with no picture. An email does not wait for a picture.

## Removed things

When a member removes an album, a photo, a story, a recipe, a recording or an event, the site keeps the rows and the files. `apps/server/src/features/bin/router.ts` gives the removed things to an admin.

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

- **For people:** the file has `family-tree.ged` and four kinds of folder. Each album has a folder with its photos. Each story has a folder with its text and its photos. Each recipe has a folder with its text and its photos. Each person with a picture or files has a folder. The names of the folders are the names that the family gave.
- **For programs:** the folder `data` has the same data as JSON files.
- **Not in the file:** the passwords, the sessions and the history of the tree. The earlier versions of the stories and of the recipes are not in the file. The things that members removed are not in the file.
- **Photos:** the file has the large copy of each photo. The site did not keep the original files.
- **Not a backup:** the site cannot read an export again. To move a site or to get it back, use a backup. See [backup.md](backup.md).

## Tour of the site

`apps/web/src/features/tour/Tour.tsx` has the steps of the tour and its guide. The guide is a bar at the bottom of the screen. It does not cover the page with a layer, so the member can use each page while the tour is open.

- **Steps:** each step opens one real page. The pages are the home page, the tree, the page of a person, the photos, the stories, the events and the page "You".
- **Person:** the page of a person is the page of the member. If the tree does not know the member, it is the first person of the tree. If the tree is empty, the tour has no such step.
- **Offer:** the server keeps the time when a member finished or stopped the tour, in `account.tour_done_at`. A member who has no such time gets the offer after sign-in. The offer waits while a new member is on the page `/you/tree`.
- **Open step:** the tab of the browser keeps the open step in its session storage. Thus a reload keeps the step, and a new visit starts with no open tour.
- **To add a step:** add an entry to `tourSteps`. Keep its text at 100 characters or fewer, because the guide must stay small on a phone. A test makes sure of that limit.

## What the site does not do yet

- An admin cannot lock a person or a story against changes.
- A member cannot move a photo to a different album and cannot change the order of the photos.
- A story has one date, not a period. It has no place.
- The stories have no reading order that a person chose.
- An event has one day. It has no end time and it does not repeat.
- An album has no videos.
- A member cannot print the drawing of the tree on one page.
- No command removes the bytes of a removed picture or file of a person.
