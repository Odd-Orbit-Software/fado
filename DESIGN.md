---
name: Fado
description: A private family site that draws each person as the cross-section of a tree, with one ring for each year.
colors:
  ink: "#000000"
  ground: "#ffffff"
  soft: "#595959"
  line: "#d9d9d9"
  deep: "#1d5c3a"
  bright: "#f1c232"
typography:
  greeting-name:
    fontFamily: "Brygada 1918, Georgia, serif"
    fontSize: "4.125rem"
    fontWeight: 500
    lineHeight: 0.95
    letterSpacing: "-0.012em"
  page-title:
    fontFamily: "Brygada 1918, Georgia, serif"
    fontSize: "2.5rem"
    fontWeight: 500
    lineHeight: 1.02
    letterSpacing: "-0.008em"
  lead-name:
    fontFamily: "Brygada 1918, Georgia, serif"
    fontSize: "clamp(1.875rem, 9.4vw, 2.375rem)"
    fontWeight: 500
    lineHeight: 1.04
    letterSpacing: "-0.008em"
  section-title:
    fontFamily: "Brygada 1918, Georgia, serif"
    fontSize: "1.5625rem"
    fontWeight: 500
    lineHeight: 1.15
    letterSpacing: "-0.008em"
  item-name:
    fontFamily: "Brygada 1918, Georgia, serif"
    fontSize: "1.4375rem"
    fontWeight: 500
    lineHeight: 1.2
  person-name:
    fontFamily: "Brygada 1918, Georgia, serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.2
  greeting:
    fontFamily: "Brygada 1918, Georgia, serif"
    fontSize: "1.25rem"
    fontWeight: 400
    lineHeight: 1.3
  story:
    fontFamily: "Brygada 1918, Georgia, serif"
    fontSize: "1.15625rem"
    fontWeight: 400
    lineHeight: 1.5
  family-name:
    fontFamily: "Brygada 1918, Georgia, serif"
    fontSize: "clamp(1rem, 4.9vw, 1.1875rem)"
    fontWeight: 600
    lineHeight: 1.15
  body:
    fontFamily: "Commissioner, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "Commissioner, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 600
    lineHeight: 1.45
  day:
    fontFamily: "Commissioner, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.45
  note:
    fontFamily: "Commissioner, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.45
  menu:
    fontFamily: "Commissioner, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.45
  initials:
    fontFamily: "Commissioner, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    letterSpacing: "0.01em"
  stage-name:
    fontFamily: "Brygada 1918, Georgia, serif"
    fontSize: "1.865rem"
    fontWeight: 600
    lineHeight: 1.124
    letterSpacing: "-0.008em"
  stage-headline:
    fontFamily: "Commissioner, system-ui, sans-serif"
    fontSize: "1.332rem"
    fontWeight: 700
    lineHeight: 1.2
  stage-lead:
    fontFamily: "Commissioner, system-ui, sans-serif"
    fontSize: "1.154rem"
    fontWeight: 400
    lineHeight: 1.21
  stage-action:
    fontFamily: "Commissioner, system-ui, sans-serif"
    fontSize: "1.077rem"
    fontWeight: 700
    lineHeight: 1
  stage-body:
    fontFamily: "Commissioner, system-ui, sans-serif"
    fontSize: "1.043rem"
    fontWeight: 400
    lineHeight: 1.277
  stage-small:
    fontFamily: "Commissioner, system-ui, sans-serif"
    fontSize: "0.932rem"
    fontWeight: 400
    lineHeight: 1.238
  stage-note:
    fontFamily: "Commissioner, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.315
rounded:
  control: "0.375rem"
  circle: "50%"
  stage-control: "0.355rem"
spacing:
  page-inset: "1.25rem"
  page-inset-40rem: "2rem"
  page-inset-60rem: "4.5rem"
  section-top: "2.75rem"
  title-bottom: "0.75rem"
  stack-gap: "0.875rem"
  row-inset: "0.6875rem"
  menu-height: "4.5rem"
  left-column: "16.5rem"
components:
  button-primary:
    backgroundColor: "{colors.deep}"
    textColor: "{colors.ground}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "0.5rem 1.375rem"
    height: "3.125rem"
  button-quiet:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "0.5rem 1.375rem"
    height: "3.125rem"
  button-quiet-hover:
    backgroundColor: "#f0f0f0"
  button-quiet-active:
    backgroundColor: "#e2e2e2"
  button-plain:
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    height: "2.75rem"
  button-plain-hover:
    textColor: "{colors.deep}"
  field:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "0 0.875rem"
    height: "3.25rem"
  member-initials:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink}"
    typography: "{typography.initials}"
    rounded: "{rounded.circle}"
    size: "2.625rem"
  member-initials-open:
    backgroundColor: "{colors.deep}"
    textColor: "{colors.ground}"
  menu-place:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.soft}"
    typography: "{typography.menu}"
    height: "4.5rem"
  menu-place-open:
    textColor: "{colors.deep}"
  trunk-mark:
    size: "3rem"
  stage-button:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ground}"
    typography: "{typography.stage-action}"
    rounded: "{rounded.stage-control}"
    height: "2.664rem"
  stage-button-active:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink}"
  stage-field:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink}"
    typography: "{typography.stage-body}"
    rounded: "{rounded.stage-control}"
    padding: "0 0.888rem"
    height: "2.620rem"
  stage-text-button:
    textColor: "{colors.ink}"
    typography: "{typography.stage-small}"
---

# Design System: Fado

## Overview

**Creative North Star: "One Ring for Every Year"**

Each person is a tree, and each year of a life is one ring. The site draws a person as the cross-section of a trunk. The drawing has dates, as a specimen in a tree-ring laboratory has. The page is white and the line is fine and black. Two colours come from the crest of the family.

The trunk is the one unusual thing on a page. All other parts are usual: a menu, titles, text, lists, fields and buttons. Typography does the primary work. A serif gives the names and the titles. A sans gives the controls and the short text.

The system has two contexts. The values in this record are the values in the code on 2026-12-23.

- **Before sign-in:** the sign-in page, the invite page, the setup pages and the message page. Each of them is the cross-section of the tree of the family. The rings are black pictures. The crest is at the heart. The main button is black.
- **After sign-in:** the frame with the menu, the home page, and the pages You, Family members and Site settings. The trunk of a person is a drawing that the code computes. The main button has the deep colour of the crest.

The product name is provisional. The name is in `packages/shared/src/product.ts` only. Read the name from that file.

**Key Characteristics:**

- A white page, black text and fine black lines.
- Two colours from the crest: a deep colour and a bright colour.
- Two typefaces: Brygada 1918 and Commissioner. The site serves both from its own files.
- One trunk is the one large or coloured thing on a page.
- A trunk has one ring for each year and a heavier ring each ten years.
- Controls are usual. A button is a box with words. A field is a box with a label above it.
- A page has one motion: the trunk grows one time when the page opens.
- There are no cards, pills, badges, gradients or cast shadows.

## Colors

The palette is black on white, one grey for second lines, one grey for fine lines, and two colours from the crest.

### Primary

- **Crest Deep** (`colors.deep`, `--deep`): the colour of an action and of the open page. It fills the main button after sign-in. It colours the open place in the menu and its short line. It fills the initials of the member when the page You is open. The value in the token is the default, leaf green.

### Secondary

- **Crest Bright** (`colors.bright`, `--bright`): the fill of the gold ring of a trunk. It has no other use. The value in the token is the default, gold.

### Neutral

- **Ink** (`colors.ink`, `--ink`): all primary text and the rings. It is also the line of a field, of a quiet button, of the circle of the initials and of the focus ring. Before sign-in it also fills the main button.
- **Page White** (`colors.ground`, `--ground`): the page, the fill of a field, the bar of the menu and the words on a filled button.
- **Soft Grey** (`colors.soft`, `--soft`): a second line of text, a hint, a placeholder, and a place in the phone menu that is not open. Its contrast on white is 7 to 1.
- **Line Grey** (`colors.line`, `--line`): the line between two rows of a list, the top line of the phone menu and the right line of the left column. Each of these lines is 0.0625rem.

### Colours from the crest

- The server finds two hues in the crest of each family (`packages/shared/src/inks.ts`). The darker one becomes the deep colour. The lighter one becomes the bright colour.
- The server makes the deep colour darker until white text on it has a contrast of 5.5 to 1 or more.
- The server makes the bright colour lighter until black text on it has a contrast of 7.5 to 1 or more.
- A crest with one hue gives a dark shade and a light shade of that hue.
- A family with no crest, or a crest with no colour, gets the default colours.
- The frame after sign-in sets `--deep` and `--bright` on its root element. The pages before sign-in do not use the two colours.

### Other uses of the deep colour in the code

The code also uses the deep colour in these places. They are small, and they are part of the build.

- The day of the next event or birthday on the home page.
- The check mark in the message line after an action.
- The line on the outer edge of the gold ring (1.6px).
- The words of a plain button on hover.

### Named Rules

**The Two Jobs Rule.** The deep colour is for an action and for the open page. The ring that a member picked is a part of an action, so it has the deep colour. The bright colour is for the gold ring only. Black on white does all other work.

**The One Trunk Rule.** The trunk is the one large or coloured thing on a page. The picture of a person stays small for this reason. Do not add a second large drawing, a coloured panel or a coloured title.

**The No Colour Before Sign-in Rule.** Before sign-in, the crest is the only colour on a page. The button is black and the rings are black.

## Typography

**Display Font:** Brygada 1918 (with Georgia, serif), `--display`
**Body Font:** Commissioner (with system-ui, sans-serif), `--font`

**Character:** Brygada 1918 is a serif with the feel of a printed catalogue. It gives names, titles and stories. Commissioner is a plain sans. It gives controls, labels, dates and short text. Both are variable fonts in `apps/web/src/assets/fonts`, with Latin and Latin Extended characters.

### Hierarchy after sign-in

The frame sets the body size: 1.0625rem with line height 1.45. From 60rem the body size is 1.125rem.

- **Greeting name** (Brygada 500, 4.125rem, line height 0.95): the first name of the member on the home page. A name of more than 7 letters is 3rem. From 60rem the size is `clamp(4.5rem, 7.5vw, 6rem)`. A long name is then `clamp(3.25rem, 5vw, 4.25rem)`.
- **Greeting** (Brygada 400, 1.25rem, line height 1.3): "Good evening," above the name. From 60rem the size is 1.625rem.
- **Page title** (Brygada 500, 2.5rem, line height 1.02): the title of each page that is not the home page. From 60rem the size is 3.25rem.
- **Lead name** (Brygada 500, `clamp(1.875rem, 9.4vw, 2.375rem)`, line height 1.04): the name of the next event or birthday. From 60rem the size is `clamp(2.75rem, 4vw, 3.5rem)`.
- **Section title** (Brygada 500, 1.5625rem, line height 1.15): the title of a part of a page. From 60rem the size is 1.8125rem.
- **Item name** (Brygada 500, 1.4375rem, line height 1.2): the name of an album or a story.
- **Person name** (Brygada 600, 1.25rem, line height 1.2): a name in the list of birthdays.
- **Story** (Brygada 400, 1.15625rem, line height 1.5): the text of a story. A line is 30em wide at most.
- **Family name** (Brygada 600, `clamp(1rem, 4.9vw, 1.1875rem)`, line height 1.15): the name in the frame, on two lines at most. From 60rem the size is 1.5rem.
- **Body** (Commissioner 400, 1.0625rem, line height 1.45): text. A paragraph is 34rem wide at most.
- **Label** (Commissioner 600, body size): the label of a field, the words on a button, the first line of a row.
- **Day** (Commissioner 600, 1rem, deep colour): the day of the next event. From 60rem the size is 1.1875rem.
- **Note** (Commissioner 400, 0.9375rem, Soft Grey): a hint, a second line of a row, the date below the greeting.
- **Menu** (Commissioner 500, 0.875rem): a place in the phone menu. The open place is 700. From 60rem a place is 1.125rem and 400, and the open place is 700.
- **Year figure** (Commissioner 500, lining and tabular figures): a year on a trunk. See Components.

### Hierarchy before sign-in

Each size is a number of stage units (see Layout). The token values are the sizes at the phone unit, 0.0222rem.

- **Stage name** (Brygada 600, 84 units, line height 1.124): the family name. A long name gets smaller letters, down to 74% on one line. A longer name has two lines, and its letters are not smaller than 62%.
- **Initials at the heart** (Brygada 600, line height 1): one letter is 250 units. Two letters are 190 units each. Three letters are 140 units each.
- **Stage headline** (Commissioner 700, 60 units, line height 72 units): the heading of an answer and "What's inside".
- **Stage lead** (Commissioner 400, 52 units, line height 63 units): the line about the site and the list below it. A problem uses this size in 700.
- **Stage action** (Commissioner 700, 48.5 units): the words on the main button.
- **Stage body** (Commissioner 400, 47 units, line height 60 units): the text in a field and the text of an answer. In a field the size is never less than 1rem.
- **Stage small** (Commissioner 400, 42 units, line height 52 units): a prompt above a form of three controls, and a text button.
- **Stage note** (Commissioner 400, 36.5 units): the privacy line. The size is never less than 0.8125rem.
- **Stage year** (Commissioner 400, 38 units, lining figures): a year label on a ring.

### Named Rules

**The Two Typefaces Rule.** Brygada 1918 is for names, titles and stories. Commissioner is for controls and short text. Do not add a third typeface.

**The Serif Weight Rule.** After sign-in, a serif title is 500. A serif name of a family or a person in a list is 600. Do not use a serif title in 700.

**The Word Space Rule.** Commissioner has a narrow word space. Text in 600 gets a word space of 0.06em more: labels, buttons and the first line of a row.

## Layout

### The frame after sign-in

- **Phone:** a top bar and a fixed bottom menu. The top bar is 4rem high. It has the crest (2.625rem high), the family name and the initials of the member. The bottom menu is 4.5rem high and has five places in five equal columns.
- **From 40rem:** the side space of the page and of the top bar changes from 1.25rem to 2rem.
- **From 60rem:** a fixed left column, 16.5rem wide, with a right line in Line Grey. It has the crest (5.25rem high), the family name, the five places as rows of 3.125rem, and the member at the bottom. The page has a space of 3.5rem above, 4.5rem on each side and 5rem below.
- **Bottom space on a phone:** the page has the height of the menu plus 3rem below its content.
- **Skip link:** "Go to the page" is the first link. It shows only with keyboard focus, white on black.

### Pages

- A page that is a form or a list is one column, 34rem wide at most. It starts at the left of the page.
- A section starts 2.75rem below the section before it. Its title has 0.75rem below it.
- The parts of a form are 0.875rem apart. They start at the left.
- Text starts at the left. No text after sign-in has a centre alignment.

### The home page

- The greeting, the trunk and the lead are the first screen. The lead is the day, the name of the event and one sentence.
- **Phone:** the trunk is `min(87vw, 21.5rem, 40svh)` wide. A full trunk goes 1.875rem past the right side of the page column. The page cuts it there and does not scroll sideways.
- **Small trunk:** a trunk with less than 45 rings stays inside the page, at the left margin.
- **From 40rem:** the greeting and the lead are on the left. The trunk is on the right, `min(46vw, 24rem)` wide, and goes 2.5rem past the column.
- **From 60rem:** the trunk is `min(40vw, 38rem)` wide.
- **From 48rem:** the sections below are in two columns, 26rem and 32.5rem wide at most. The space between them is `clamp(2.5rem, 6vw, 6rem)`.
- **Cap:** the first screen and the two columns are 73rem wide at most. Thus the trunk stays beside the words on a very wide screen.
- **Photos:** three photos in one row with the proportions 5 to 3 to 3. The space between them is 0.375rem. The height is 8.25rem, then 10rem from 48rem, then 12.5rem from 60rem.

### The page of a person

- The name, the trunk and the chosen year are the first screen.
- **Phone:** the name is first. The trunk is below it, in the centre, `min(84vw, 20.5rem, 42svh)` wide. The chosen year, the slider and the events of that year are below the trunk.
- **From 48rem:** the name and the chosen year are on the left. The trunk is on the right, `min(44vw, 26rem)` wide, then `min(38vw, 34rem)` from 60rem.
- **Below:** two columns from 48rem. The left column has the years of the life and the facts. The right column has the family.
- **A wrong link:** the plain link "Remove a link" is the last link below the family. Its page is a narrow page with one list for each kind of relative. Each row has the plain button "Remove the link". When the member selects it, the two answers come below the name. They are the Deep Green button "Yes, remove the link" and the plain button "Keep the link". After the removal, a line above the lists says what changed. The quiet button "Put the link back" is below that line.
- **A date that a member added:** a row in the years of the life, as the rows that the tree gives. The plain link "Change" is at the right of the row. The plain link "Add a date" is below the list.
- **Picture:** the picture of the person is a small print below the name. It is 4.25rem wide, then 5.5rem from 60rem. It has the proportions 4 to 5 and square corners. The life years and the relation are beside it. A touch opens the full picture. A person with no picture has no placeholder.
- **Files:** a list in the right column, below the family. Each row has the name of the file as a link in 600 and one line in the Note size and Soft Grey. A plain button removes the file.
- **Chosen year:** a figure in Brygada 1918 500, 2.75rem, then 3.5rem from 60rem. One line in Soft Grey beside it gives the age and the number of the ring.

### The tree page

The tree page has two views. The first view is the drawing. The second view is the lists. One plain link below the first text of the page changes the view. The year control and the field to find a person are above the two views. From 48rem they are side by side.

**The drawing:**

- Each person is a trunk mark with the name below it in Brygada 1918 600, 1.0625rem, in two lines at most. Below the name are the years of the life in Commissioner, 0.8125rem, in Soft Grey. The member has the word “You” in 700 in place of the years.
- One generation is one row. A row is 10rem high. A person is 6.5rem wide. Two partners are side by side. Two families that are side by side have 0.3 of that width more between them.
- The lines are black, 1px, with square corners. A line between two trunks joins two partners. A line goes down from the middle of that line, across, and down to each child. With one parent, the line starts below the years of the parent.
- **The line of the member:** the lines from the first people of the drawing down to the member are 2px. No other line is heavy.
- **Parents who are not in the drawing:** a short line with a ring of 0.4375rem is above the person. It is a link to the drawing of that person. The target of the link is 2.75rem.
- A drawing starts from one person. The descendants are below. The ancestors are above. The title of the drawing names the person. The first drawing starts from the ancestor of the member who has the most descendants.
- The drawing is at the left edge of the text. It has no box and no background. A drawing that is wider than the page moves to the side in its own frame, and the page moves up and down as usual. On a phone the frame goes to the two edges of the screen. The scroll bar is thin and black.
- When the drawing opens, the first person is in the middle. If the member is then outside the page, the drawing moves only as far as keeps the member in view.
- A mouse can move the drawing with a drag. The drawing has no motion.
- **The whole drawing:** above a drawing that is wider than the page is the plain button "Show the whole drawing". The drawing then has the width of the page and does not move to the side. A person is a trunk mark with no name. The mark is 0.62 of the width of one person, and 3rem at most. A row is 2.3 times the mark and 0.875rem high, and 2.75rem at least.
- **The marks of the whole drawing:** a mark of 2.5rem or more has one ring each ten years, as usual. A smaller mark has one ring each thirty years. A mark below 1rem has only the bark. The mark of the member is filled with ink. Nothing else in the drawing is filled.
- **From the whole drawing to a part:** the pointer is a magnifier. A touch or a click shows the names again, with that part in the middle of the frame. The plain button is then "Show the names" until the member does this. One line in the Note size below the drawing says what a touch does.
- **A name in the field:** the people with a different name are at 28% strength. The first person with the name comes into view.
- **An earlier year:** the people who were not born are not in the drawing, and neither are their lines. The other people stay where they are. A living person has the age in place of the years.
- Below the drawing, one line in the Note size says what the heavy line and the short line mean. Then plain links open the other drawings.

**The lists:**

- The people are in lists, one list for each generation, the oldest generation first. The title of a list names the generation from where the member is on the tree, for example “The generation of your grandparents”.
- Two partners are one after the other in a list.
- **From 48rem:** the generations are in two columns. **From 80rem:** three columns.

### The photo pages

- A photo is the only picture on these pages. It has square corners and keeps its proportions, as a print. It has no frame, no shadow and no text on it.
- **The albums:** each album is one link. It has a row of its first three photos with the proportions 5 to 3 to 3. Below the row are the name in Brygada 1918 500, 1.4375rem, and one line in Soft Grey. An album with one or two photos keeps the three places. An album with no photos has no row of photos. From 48rem the albums are in two columns.
- **An album:** the photos are in rows of one height: 6.75rem, then 10rem from 48rem, then 12.5rem from 60rem. A wide photo takes more of the row. The space between photos is 0.375rem. The last row does not stretch.
- **One photo:** the photo is `min(74svh, 46rem)` high at most. The name of the album and the number of the photo are above it. The caption is below it in Brygada 1918, 1.1875rem. The links to the photo before and to the next photo are below the caption, at the two edges of the photo. The arrow keys do the same.
- **The people in a photo:** a section with the title "In this photo", below the caption. Each person is a row with the trunk mark, the name and one line, as in a story. The plain action "Remove" is at the right of the row. A select field adds a person. The page of a person shows the photos in rows 5.5rem high, below the stories.
- **The share page:** the password is in Brygada 1918 500, 1.75rem. The link and the password each have a quiet button that copies it.
- **A guest:** the pages of a guest have no menu. A bar at the top has the crest, 2.5rem high, and the name of the family. A guest has no buttons on an album or on a photo.

### The story pages

- A story is text to read. The pages are type and space. The only drawing is the small trunk of each person of a story.
- **The stories:** each year is a figure in Brygada 1918 500, 2.75rem, with a line above it. The stories of that year are below the figure. From 48rem they are beside it, 8.5rem from the left. A story is one link. It has the title in the Item name size and two lines of its text in Brygada 1918, 1.0625rem. Below them is one line in Soft Grey.
- **A story:** the text is in Brygada 1918, 1.1875rem, with a line height of 1.6. A line is 34em long at most. A linked name has a fine underline. On hover it is in the deep colour.
- **The people of a story:** a list of rows below the text. Each row has the trunk mark of the person as in the year of the story. Beside it are the name, the age in that year and the relation to the member.
- **From 60rem:** the list of people is at the right of the text and stays in view. The paragraph at one third of the height of the screen has a line of 0.125rem in ink at its left. The people of that paragraph are in black. The other people are in the grey `#767676`, the lightest grey that small text can have on white. If the paragraph has no linked name, all people are in black.
- **The form:** one column, 34rem wide at most. The text field is in Brygada 1918, 1.125rem, and gets taller with its text. Each question about a name has a line of 0.1875rem in ink at its left. A person in a question is a row with a trunk mark and a quiet button.
- **The photos of a story:** a section below the text with the title "Photos", in the rows of an album. The button "Add photos" is the second button of the page, with a line and no fill. Each photo opens the page of one photo, as in an album. The title of the story is above the photo.
- **A story on a trunk:** a ring with a story has a dot in ink on the line of the chosen year. The radius of the dot is 3.4 units.
- **Recordings:** a section with the title "Recordings", below the photos of a story. Each recording is a row between two lines. The row has the name in 600, the player, who added it in Soft Grey, and a plain "Remove the recording". The player has three parts: a quiet button with the word "Play" or "Pause", a line in Deep Green, and the time in Soft Grey. The page does not use the player of the browser, because each browser draws a different one.
- **Comments:** a section with the title "Comments", below the photos of a story and below the people of a photo. Each comment is a row between two lines: the initials of the member, the name in 600, the day in Soft Grey, then the text. The member who wrote a comment has a plain "Remove" at the right of the name. The form is one text field and a quiet button.

### The recipe pages

- A recipe is text to read and to cook from. The pages are type and space, as the story pages are. The only drawing is the trunk mark of the person whose recipe it is.
- **The recipes:** each person is a row with a trunk mark, with a line above it. The recipes of that person are below the row. From 48rem they are beside it, 17rem from the left. The oldest person is first. The recipes of no one person are last, below the title "Recipes of the family" in Brygada 1918 600, 1.25rem. A recipe is one link. It has the name in the Item name size and two lines of its ingredients in Brygada 1918, 1.0625rem. Below them is one line in Soft Grey.
- **A recipe:** below the title is one line of facts in Soft Grey. The text about the recipe is in Brygada 1918, 1.1875rem, as the text of a story.
- **The ingredients:** a list in Brygada 1918, 1.125rem. Each ingredient is between two lines. Above the list is the row of the person whose recipe it is. Below the list is the quiet button "Cook this recipe".
- **The steps:** each step has its number as a figure in Brygada 1918 500, 1.6875rem, in a column of 2.25rem. The text is beside the figure in Brygada 1918, 1.1875rem, with a line height of 1.6. A line is between two steps. The numbers are there because the steps are a sequence.
- **From 60rem:** the steps are at the left. The person and the ingredients are at the right and stay in view, as the people of a story do.
- **Below the steps:** the photos, the recordings, the stories with this recipe and the comments, each as on the page of a story.
- **Stories with this recipe, recipes in this story:** a list of rows. A row has the name as a link in Brygada 1918 600, 1.25rem, and a plain "Remove the link". Below the list is one select field. The quiet button "Add the story" or "Add the recipe" shows after the member chooses.
- **The page for the kitchen:** one column, 44rem wide at most. Each ingredient and each step is a row between two lines. The row has a box of 1.75rem and the text in Brygada 1918, 1.375rem. From 48rem the text is 1.625rem. The row is one control. A ticked box is the deep colour. The text of a ticked row is Soft Grey, and a ticked ingredient has a line through it. The first step with no tick has a line of 0.1875rem in ink at its left, in the margin of the page.
- **The form:** one column, 34rem wide at most. The fields for the ingredients, the steps and the text are in Brygada 1918, 1.125rem.

### The event pages

- The events are a calendar in type. A day is a figure. The only drawing is the trunk mark beside a birthday.
- **The calendar:** each month has a line above it and its name in Brygada 1918 500, 1.6875rem. From 48rem the name is at the left and the days are beside it, 12.5rem from the left.
- **A day:** the number of the day is a figure in Brygada 1918 500, 2.125rem, in a column 3.25rem wide. The short name of the day of the week is below it in Soft Grey, 0.875rem. For the day of today, the word "Today" is there.
- **An event in the calendar:** one link. It has the name in the Item name size. Below it is one line in Soft Grey with the time, the place and the answers.
- **A birthday or an anniversary:** one line in Commissioner. The name is in ink at weight 600 and the other words are in Soft Grey. A birthday has the trunk mark of the person, 1.75rem wide, and is a link to the person. These lines are smaller than an event, so the plans of the family are the first thing that a member reads.
- **The calendar on a phone:** a plain action below "Add an event" opens a page in the narrow column. The page has the address with the quiet button "Copy the address", as the page that shares an album. Below it, one section for each calendar program gives the steps as a numbered list.
- **An event:** one column, 36rem wide at most. The day and the time are in Brygada 1918 500, 1.5625rem. The place is below them at 1.0625rem.
- **The answer:** before the answer, the section has the title "Are you going?", the main button "I'm going" and the plain action "Can't make it". After the answer, the title is the answer and one plain action changes it.
- **The answers of the family:** three lists: "Going", "Not going" and "No answer". Each has its number in Soft Grey and the names as one sentence.
- **The form:** one column, 34rem wide at most. The day and the time use the date control and the time control of the browser, because a phone then shows its own picker.

### The page "Who are you on the tree?"

- One column, 34rem wide at most. The title is a question. One sentence below it says what the answer does.
- **A person:** a row with the trunk mark, the name, and one line in Soft Grey with the year of birth and the parents. The quiet button "This is me" is at the right of the row and stays on one line. A fine line is between two rows.
- **The sections:** "People with your name", then one field to find a different person, then "You are not on the tree" with one quiet button. The plain link "Do this later" is last.
- The page has no filled button. Each answer is as good as the others.
- **A new member:** the page opens before the home page. The guide of the tour is not on the screen until the member answers or leaves the page.

### The guide of the tour

- The tour is a guide and not a layer. It is a bar at the bottom of the screen with a black line, 0.125rem, above it. The page above it stays in full colour and stays in use. No part of the page gets a dark cover, a bubble or an arrow.
- **Position:** on a phone the bar is above the menu and is as wide as the screen. From 60rem it is at the bottom of the screen, beside the menu column.
- **The mark:** a small trunk with one ring for each step, 3rem wide on a phone and 4rem from 60rem. The rings of the steps that are done are black. The ring of the open step is gold, 3.5px. The rings of the later steps are grey, #c4c4c4. The gold ring has the same meaning as on the trunk of a person: the ring that comes next.
- **The words:** the count ("Step 2 of 7") is in Soft Grey, 0.875rem. The title is in Brygada 1918 500, 1.3125rem. The text has 100 characters at most and is in Commissioner, 0.9375rem.
- **The actions:** the main button is "Next". The plain actions "Back" and "Stop the tour" come after it. The last step has the main button "Finish the tour" and no "Stop the tour".
- **Layout:** on a phone the mark, the count and the title are in one row. The text is below them and the actions are below the text. From 60rem the bar is one row: the mark, the words, the actions.
- **Room for the page:** while the guide is open, the page has more room at its end. Thus the guide does not hide the last lines.
- **Motion:** none. A step changes the page and the words at the same time.

### The stage before sign-in

The approved comp is a drawing of 1536 by 2752 units. One custom property, `--u`, is the length of one unit. Each length, type size and position is a number of units.

| Layout | Screen | Ring plate | Place of the words |
| --- | --- | --- | --- |
| Phone | Aspect ratio less than 2 to 3. | `rings.png` | Inside the trunk. |
| Tablet | Aspect ratio of 2 to 3 or more, and not a wide screen. | `rings-wide.png` | Inside the trunk. |
| Wide | Aspect ratio of 5 to 4 or more and a width of 48rem or more. Or aspect ratio of 3 to 2 or more and a width of 40rem or more. | `rings-full.png`, or a smaller copy | In one column on the right of the trunk. |

- **Phone unit:** the stage is as wide as the screen. The unit grows to 0.0222rem, but not to more than 1.5 times the width of the screen. The rings then run past the sides.
- **Tablet unit:** the height of the screen divided by 2260. It is never less than 0.0206rem and never more than 0.031rem.
- **Heart:** the heart of the tree is at 768, 1055. The disc for the crest is 456 units wide.
- **Pocket:** the words start 1354 units from the top. The column of words is 868 units wide. The block of words and controls is 714 units high.
- **Low screen:** the stage moves up by as much as 500 units, so the form is on the first screen.
- **Wide columns:** the column of words is 32% of the width of the page. It is never less than 17rem. Its largest width is 28rem, or 22% of the page on a very wide screen.
- **Wide trunk:** the trunk is a square. Its side is 1.4 times the width of its part of the screen. It is not less than 118% and not more than 150% of the height of the screen. It runs past the left side, the top and the bottom. It stays in its place when the words scroll.
- **Wide units:** the unit of the trunk is its side divided by 2400. The unit of the words is the width of the column divided by 868.
- All text before sign-in has a centre alignment.

### Named Rules

**The Usual Layout Rule.** After sign-in, the frame, the menu and the forms are the usual ones. Only the trunk leaves the column.

**The Real Data Rule.** The home page shows a section only when the family has data for it. An empty section does not show.

**The Fixed Pocket Rule.** Before sign-in, nothing below a change moves. A problem takes the place of the line about the site. An answer takes the place of the form.

**The Past the Edges Rule.** Before sign-in, the trunk is larger than the screen in each layout. Do not show a full ring plate with white space around it.

## Elevation & Depth

The system is flat. There is no cast shadow, no blur, no tonal layer and no gradient fill. A fine line or white space separates two things. The fixed phone menu is white with a top line of 0.0625rem in Line Grey.

The focus ring is flat also. It is a white gap of 0.1875rem and then a black line of 0.1875rem. The code makes the white gap with a `box-shadow` that has no blur. That is not a cast shadow. A place in the menu has its focus ring 0.375rem inside its box.

Before sign-in, a white area on top of the rings is the only form of depth. The white areas are the pocket, the disc and the patch behind a year label.

### Named Rules

**The Flat Rule.** A surface does not lift, glow or cast a shadow. To separate two things, use white space or a line of 0.0625rem in Line Grey.

**The No Box Rule.** A group of content has no card around it. A status has no pill and no badge. A section is a title and its content.

## Shapes

- **Controls:** a button and a field have gently curved corners (0.375rem, `rounded.control`) and a line of 0.09375rem.
- **Circles:** the initials of a member are in a circle of 2.625rem with a black line of 0.09375rem.
- **Photos:** photos keep square corners, as prints.
- **Rings:** each ring is one closed, wavy line around the heart. No ring is a perfect circle. Two rings do not cross.
- **Icons:** line drawings in a box of 24 units, with round ends and round joins. The line is 2 units. In the menu the line is 1.6 units and the icon is 1.5rem. In a row and in a message line the icon is 1.25rem.
- **Lines of a list:** a line of 0.0625rem in Line Grey is between two rows. There is no line above the first row or below the last row.

### Named Rules

**The Closed Ring Rule.** Each ring of a computed trunk is one closed line. No line ends, and no line joins a different line.

**The Constant Line Rule.** The lines of a large trunk keep their weight when the drawing changes size. A trunk on a phone and a trunk on a wide screen have the same fine line.

## Components

### Trunk

The signature of the system (`apps/web/src/ui/Trunk.tsx`, `apps/web/src/ui/rings.ts`). It is the cross-section of the tree of one person.

- **Rings:** one ring for each full year of the life, from the heart to the bark. The id of the person is the seed, so a person always has the same trunk.
- **Line weights:** a ring is 0.5px. Each tenth ring is 1.3px. The bark is 2.2px. The lines do not scale with the drawing.
- **Finer lines:** a page can set `--ring-line`, `--decade-line` and `--bark-line`. Below 60rem the home page sets 0.4px, 1.1px and 1.8px, so the rings stay apart.
- **Size:** a trunk with 90 rings or more has a radius of 160 drawing units. A younger person has a smaller trunk, down to one half of that radius.
- **Gold ring:** a band of 7 units outside the bark, filled with the bright colour. It is the year that the next birthday completes. Its outer edge is a line of 1.6px in the deep colour.
- **Years:** a year figure is on each tenth ring, on one diagonal line that goes up and to the right. No figure is on the last 5 rings. Each figure has a white edge, so the rings do not touch it.
- **Year size:** 11.5 drawing units, and each second figure shows. From 60rem the home page sets 7.4 units and shows each figure.
- **Text for a screen reader:** the drawing has a sentence that gives the number of rings and the years.
- **Growth:** when the page opens, the rings come into view from the heart to the bark. Each ring takes 420 ms. The bark starts at 900 ms or before. The years come at 900 ms. The gold ring comes last, at 1150 ms, and takes 700 ms. The easing is `cubic-bezier(0.16, 1, 0.3, 1)`.
- **Reduced motion:** the full trunk shows at once.

- **Chosen ring:** on the page of a person, one ring is 2.6px in the deep colour. A black line of 1.2px goes from the heart to 16 units past the bark. A dot in the deep colour, with a white edge, is where the line crosses the ring. A touch or a drag on the rings picks a ring. A finger that moves up or down still moves the page. The chosen ring comes into view at 1000 ms, after the trunk.

### Year control

A slider of the browser that picks a year, 2.75rem high for a finger, with the deep colour as its accent. The chosen year is a large figure above it.

- On the page of a person it goes from the year of the birth to the last year of the life. It does the same work as a touch on the rings, for the keyboard and for a screen reader.
- On the tree page it goes from the first year of birth on the tree to this year. For an earlier year, the page shows only the people who were born, and each trunk mark is as large as in that year.
- The focus ring of the slider is inside the control, so it does not cover the text below.

### Trunk mark

The small trunk beside the name of a person in a list, and above the name of a person in the drawing of the tree (`TrunkMark`).

- **Size:** 3rem.
- **Lines:** the bark (1.5px), one ring for each ten years (0.6px) and a black dot at the heart.
- **Size by age:** the mark of a person of 80 years or more fills the 3rem. The mark of a younger person is smaller, down to 55% of that radius.
- It has no years, no gold ring and no motion. A screen reader does not read it.

### Buttons

- **Shape:** gently curved corners (0.375rem), 3.125rem high at least, with 1.375rem of space on each side of the words. The words are Commissioner 600.
- **Primary:** filled with the deep colour, with white words. On hover the fill is 82% deep colour and 18% black. On press the fill is 68% deep colour and 32% black.
- **Quiet:** white with a black line of 0.09375rem and black words. It is a second action. On hover the fill is `#f0f0f0`. On press the fill is `#e2e2e2`.
- **Plain:** underlined words in 600 with no box, 2.75rem high for a finger. The underline is 0.09375rem, 0.25rem below the words. On hover the words have the deep colour.
- **Wide:** a button can have the full width of its column. The button of the invite form does.
- **Busy:** the button stays in the tab order and does nothing. Its opacity is 0.55 and the pointer shows progress.
- **Link as a button:** a link to a page can have each of these looks.
- **File:** the label of a hidden file field is a quiet button.

### Fields

- **Style:** white fill, black line of 0.09375rem, gently curved corners, 3.25rem high, 0.875rem of space on each side of the text.
- **Label:** above the field, in 600. The member can always see it.
- **Hint:** between the label and the field, in the Note size and Soft Grey.
- **Placeholder:** Soft Grey.
- **Focus:** the focus ring (see Elevation & Depth).
- **Problem:** the line of the field is 0.1875rem. The message line gives the problem in words.

- **List of choices:** a `select` has the style of a field, with a black arrow of 0.875rem on the right.
- **Tick box:** a square of 1.625rem with a black line of 0.09375rem and corners of 0.25rem. When ticked, the fill is the deep colour and the tick is white. Its words are beside it in 600.
- **Date:** three fields in one row with one name for all: the day, the month as a list of choices, and the year. Each has a small label in Soft Grey. Only the year is necessary.

### Message line

The line of a form that says what happened. It is above the button of the form. It has no height while it has nothing to say.

- **Done:** a check mark in the deep colour and a sentence in 500.
- **Problem:** a circle with an exclamation mark in black and a sentence in 700.
- After a change, the page scrolls so the fixed menu does not hide the line.

### Rows

A list of members, invites or pages.

- **Row:** 0.6875rem of space above and below, and 0.875rem between its parts.
- **Text:** a first line in 600 and an optional second line in the Note size and Soft Grey.
- **Go row:** a row that is one link to a page, 2.75rem high at least, with a chevron in Soft Grey at the right. On hover the first line gets an underline.
- **Action in a row:** a plain button at the right, for example "Cancel".

### Initials

The first letters of the name of a member, in a circle of 2.625rem with a black line. The letters are Commissioner 600 at 0.875rem. When the page You is open, the circle in the frame has a fill of the deep colour and white letters.

### Navigation

- **Phone menu:** five places, each with an icon above a word. A place is Soft Grey. On hover it is black.
- **Open place on a phone:** the deep colour, 700, and a short line of 1.75rem by 0.1875rem at the top of the bar.
- **Left column from 60rem:** each place is a row with an icon and a word, in black. On hover the row is `#f3f3f3`.
- **Open place in the column:** the deep colour, 700, and a line 0.25rem wide at the left side of the row.
- **Family:** the crest and the family name are one link to the home page. A family with no crest shows its initials in Brygada 600 (1.625rem, then 3.25rem from 60rem).
- **Member:** the initials are a link to the page You. From 60rem the name is beside them, and it gets an underline on hover and when the page is open.
- **Search:** on a phone, a magnifier of 1.5rem in a target of 2.75rem, beside the initials. From 60rem it is a row below the five places, 1rem lower, with the same marks for hover and for the open page.

### Ring stage (before sign-in)

The shared stage for each page before sign-in (`apps/web/src/features/rings/RingStage.tsx`). It holds the ring plate, the year labels, the heart and the words.

- **Ring plates:** black pictures in `apps/web/src/assets/plates`. An image model drew `rings.png` from the approved comp. `tools/make-ring-plates.py` makes `rings-wide.png`, `rings-full.png` and two smaller copies of the full trunk. `docs/development.md` has the section "Ring plates". Do not edit a plate by hand.
- **Heart:** a white disc. It holds the crest inside an area of 314 by 419 units. With no crest it holds the initials of the family, 3 letters at most. With no letters it holds a black dot of 44 units.
- **Year labels:** 1900, 1950, 2000 and the present year. Each has a white patch that breaks the ring line, and each turns to the slope of its ring. On a wide screen the years are in one straight line from the heart.
- **Growth:** when the plate is ready, the rings grow outward from the heart one time. The growth takes 2000 ms with `cubic-bezier(0.25, 0.46, 0.45, 0.94)`. Its edge is hard. A year label shows when the growth gets to it.
- **Reduced motion:** the rings are fully grown when the page opens.
- **Main button:** a solid black bar with white words in 700, as wide as the column of words, 120 units high. A press turns it to black on white with a black line of 5 units. A page has one.
- **Field:** white fill, black line of 5 units, 118 units high. The placeholder names the field in full black. Typed text is 700. A label for a screen reader is always present.
- **Text button:** underlined text in the Stage small size. The underline gets thicker on hover. The area for a finger is larger than the words.
- **Problem line:** a problem has the place of the line about the site, in 700.
- **Answer:** an answer has the place of the form: a Stage headline, one paragraph and one button.
- **What's inside:** a Stage headline, a list of four lines and the "Made with" line (`Inside.tsx`).

### Emails

An email has the look of one of the two contexts (`apps/server/src/mail/html.ts`). The page is white and 600px wide at most. Each style is on its element, because many mail programs read no style sheet.

- **Heart email:** for an email that opens the door: the sign-in link, the invite and the two emails about an email address. It follows the sign-in page. The picture at the top is 600 by 280: the rings past each edge, with the crest at the heart. Below it is the family name (Brygada 600, 30px). Then comes a title (Commissioner 700, 22px) and centred text in a column of 430px. The button is black and 380px wide at most, with words in 700.
- **Core email:** for an email from inside the site: events, the weekly email and the requests. It is a letter with a left alignment. The picture at the top is 600 by 145. The crest is at the heart on the left, and the rings go out to the bark on the right. The years 1900, 1950, 2000 and the present year are below their rings. Below the picture is the family name (Brygada 600, 21px). Then comes a title (Brygada 500, 38px, and 33px on a phone) and the text. The button has the deep colour, with words in 600.
- **Pictures:** `tools/make-mail-art.mjs` makes the ring pictures, the years and the letters of the initials. The server puts the crest on the picture (`apps/server/src/mail/art.ts`). Text in a picture is only the years and the initials.
- **Rows:** a list is rows with a line of 1px in Line Grey between them. A row has a first line in 600 and a second line in Soft Grey at 15px. A row with a page is a link with no underline.
- **Words of a member:** a question from a member is in Brygada 400 at 18.5px, as a story.
- **Last part:** small lines in Soft Grey at 14.5px. In a core email a line of 1px in Line Grey is above them. The link that stops an email is here.
- **One button:** an email has one button at most. Do not add a second button or a coloured panel.
- **No gold:** an email does not use the bright colour. The crest and the button are its only colour.

### Differences between the two contexts

| Part | Before sign-in | After sign-in |
| --- | --- | --- |
| Trunk | A black picture of the tree of the family, larger than the screen. | A computed drawing of one person, inside the page. |
| Main button | Black, words in 700. | Deep colour, words in 600. |
| Colours of the crest | Not in use. The crest is the only colour. | The deep colour and the bright colour are in use. |
| Field label | The placeholder names the field. | A label is above the field. |
| Typed text | 700. | 400. |
| Headings below the name | Commissioner 700. | Brygada 500. |
| Alignment | Centred. | Left. |
| Sizes | Stage units. | rem. |
| Problem | A line in 700 above the form. | A message line with an icon, and a heavier line on the field. |
| Growth | 2000 ms, a hard edge that moves outward. | Each ring comes into view in its turn, about 1850 ms in all. |

## Do's and Don'ts

### Do:

- **Do** make the trunk the one large or coloured thing on a page.
- **Do** use the deep colour for the main action and for the open page.
- **Do** use the bright colour for the gold ring only.
- **Do** read `--deep` and `--bright` from the frame. The server takes them from the crest.
- **Do** use Brygada 1918 for names, titles and stories, and Commissioner for controls and short text.
- **Do** use the shared controls in `apps/web/src/ui/ui.tsx`: `Button`, `ButtonLink`, `Field`, `PageTitle`, `Section`, `Initials` and `GoRow`.
- **Do** put a label above each field after sign-in.
- **Do** keep a form page or a list page in one column of 34rem at most.
- **Do** separate rows with a line of 0.0625rem in Line Grey.
- **Do** keep each target for a finger 2.75rem high or more.
- **Do** show the full trunk at once when a person asks for reduced motion.
- **Do** use `RingStage` for each page before sign-in, and keep its black button.
- **Do** make a ring plate with `tools/make-ring-plates.py`.

### Don't:

- **Don't** put a card, a pill or a badge around content.
- **Don't** use a gradient fill, a blur or a cast shadow.
- **Don't** use the bright colour for text, a button or a background.
- **Don't** use the deep colour for decoration or for a title.
- **Don't** add a second motion to a page. The growth of the trunk is the only motion.
- **Don't** draw a ring as a perfect circle.
- **Don't** show two large trunks on one page.
- **Don't** add a third typeface.
- **Don't** show a section of the home page that has no real data.
- **Don't** use the colours of the crest on a page before sign-in.
- **Don't** show a member name, a face or a family fact on a page before sign-in.
- **Don't** write the product name in a component or a style.
