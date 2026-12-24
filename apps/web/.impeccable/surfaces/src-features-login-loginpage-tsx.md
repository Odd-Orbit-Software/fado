---

version: 1
slug: "src-features-login-loginpage-tsx"
primary_target: "src/features/login/LoginPage.tsx"
related_targets: []
---

# Login page

## Scope

- Surface: the login page of one family's site. It is the only page that a person outside the family can open, apart from a shared album.
- Visitor mode: Persuade.
- Audience: a relative, often an older one, who opened an invite or login link on a phone.
- Job: recognise the family's own place, then type an email address to get a login link.
- Content: the crest, the family name, one line about the site, the email field, the button, the privacy line, the password link, "What's inside" (Photos, The tree, Stories, Events), "Made with Fado".
- Constraints: strictly private, so the page shows no member names, faces or family facts. The crest and the family name are the only things that change between families. A family uploads its crest as a picture, often with a white background. The server makes that background clear.
- Approved comp: `.impeccable/mocks/decision/rings-mono.png` (the user chose "Rings in Black and White", then the "Centred rings" layout, on 2026-12-23).

## Direction contract

THESIS: The family's years are tree rings and the tree is still growing. The page is the cross-section of that tree. It refuses the usual login page of a logo above a form in a card.

OWN-WORLD: One-bit black on white. Solid black lines and solid black fills, no greys, no shadows, no gradients. The crest is the only colour. Ring lines are slightly wavy and unevenly spaced, as in a real tree, and never perfect circles. Small year labels ride the rings. One sturdy, friendly sans. Controls have a black outline, and the main action is a solid black bar with white words.

STORY: The relative sees the crest at the heart of the tree and the family name, understands that the place is private, types an email address, and gets a login link.

FIRST VIEWPORT: Rings fill the phone screen and run past its edges. The crest sits in a white disc at the heart, a little above the middle. The labels 1900, 1950, 2000 and 2026 ride the rings to the upper right. The family name, the line of text, the email field and the black button stack in a calm white pocket inside the newest ring, which is the thickest line. The button is the primary action.

SIGNATURE INTERACTION AND MOTION: When the page opens, the rings grow outward from the heart, one after the other, and the newest ring lands last. Growth outward is the only motion on the page.

FORM: Growth Rings, position 6 of 7 on the ordered list. The user asked for new colours, and the palette comes from the one-bit HyperCard world of the second hand. seed:c4da753d13930860

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Not to be taken literally from the comp

- The soft grey shadow around the crest disc. The world has no greys or shadows.
- The exact path of each ring line. The rings are a picture (a plate) that an image model made from the comp. The user approved the plate.

## Decisions after the comp

- Scale on a phone: the user chose "Larger" on 2026-12-23, from two renders at 390 by 844.
  - On a phone the stage is as much as 1.5 times the width of the screen. The text in the field is then 16 px or more.
  - The rings run past the sides of the screen.
  - The label of the present year is on the newest ring below the form.
  - On a screen of 544 px or wider, the page has the proportions of the comp.
- A screen that is wider than 2 to 3 shows the full width of the trunk. The user has not reviewed this layout.
  - The trunk runs off the top of the screen, as the rings do in the comp.
  - The height of the screen sets the scale, so that the form is on the first screen.
  - A second ring plate, `rings-wide.png`, has the approved plate in its middle, without change.
  - `tools/make-ring-plates.py` computes the new parts of that plate. No image model drew them.
  - On each side of the approved plate, 11 ring lines leave the frame and 8 come back. Thus 3 lines on each side cannot close. Each of them is a wedging ring: it runs into the ring outside it at a flat angle, as a locally absent ring does in real wood.
- A family with no crest first had the pith, a black dot at the heart. The user then chose initials (see below).
- The stage (rings, years, heart, title and pocket) is a shared component, `src/features/rings/RingStage.tsx`. Each page that a person can open before they log in uses it.
- A year label that is above the top of the screen does not show.
- A family name of more than 27 letters has two lines. Its letters are never smaller than 62% of the full size, so the name is always larger than the line below it.
- The ink is #000000, the same black as the ring plates.
- The server makes the white background of each uploaded crest clear (`apps/server/src/features/media/prepare-crest.ts`). The sample crest plate came from the same step.
- A two-line family name keeps the height of one line in the layout. Its first line goes up, into a taller white place, so that nothing below it moves.
- The private note is never smaller than 13 px.

## Decisions of the user after the first finish review (2026-12-23)

- The user saw the wide layout at 1896 x 1075 and said: "the text falls off the bottom, I think to form should be moved to the side on large enough screens."
  - The rule is for a screen with an aspect ratio of 5 to 4 or more and a width of 48rem or more. A narrower screen needs a ratio of 3 to 2 and a width of 40rem, as a phone on its side has. Such a screen shows the trunk on the left and the words on the right. The words are the name, the line about the site, the form, the note, the link, "What's inside" and "Made with".
  - The trunk stays in view when the words are taller than the screen.
  - The headline is on the same line on each page that uses the stage.
- For a family with no crest, the user chose: "Family Initials, up to 3 letters". The initials are bold black letters at the heart of the rings. `familyInitials` in `packages/shared/src/family.ts` makes them from the name of the family. The black dot (the pith) shows only if the name has no letters.

## Decisions of the user after the second finish review (2026-12-23)

The user compared two wide layouts in the browser and answered three questions.

- Wide layout: the user chose "B: past the edges". The trunk is larger than the screen. It is always higher than the screen, so it runs past the left side, the top and the bottom. Its heart is at the middle of the height of the screen, and its bark stops before the words. The layout with a full trunk and white space around it is gone.
- Ring artwork: the user said of the first full trunk, which closed the rings of the approved plate with computed curves: "too big a gap on the right. two options, have the entire tree generated by a script with no merging lines, or very minimal ones. have gemini generate another full tree ring and use that".
  - Claude took the first option. `tools/make-ring-plates.py` now computes all of `rings-full.png`. It has 24 lines. Each line is one closed curve around the heart, so no line ends and no line joins a different line. The number of the lines, their thickness and the spaces between them come from the approved plate. No image model drew it.
  - The third finish review said that the first computed trunk was too smooth: it did not look like the hand of the approved plate. The script now gives each ring its own slow changes and small changes of direction, in the amounts that Claude measured on the approved plate. Each line has one thickness.
  - `rings-full-medium.png` and `rings-full-small.png` have thicker lines. The browser uses them when the trunk is small, so that a thin ring does not look grey.
  - The full trunk has its own places for the four years. `rings-full.json` has them. The present year is on the bark, which is the newest ring.
  - The user saw the second computed trunk, chose "Close, but adjust" and said: "just keep the year markers going in a straight line even if its off the screen". The four years are now in one straight line from the heart, at the angle that they have in the approved plate. On a wide screen the place of the present year is thus above the top of the screen, or half above it, and that year does not show. The user accepted a year that is off the screen. A year that the top of the screen cuts does not show at all.
  - A window that is almost square (for example 1000 x 1000) has the layout of a tablet that a person holds upright.
- Tablets held upright: the user said "Yes, keep it". Such a screen keeps the form in the trunk and `rings-wide.png`. "What's inside" is below the first screen, as on a phone.
- The outer edge of the growth is now hard. Before, it was soft, and some lines were grey for a moment.
- The growth stops at the outside of the bark of each plate, so the bark arrives at the end of the 2 seconds.
- A press on the send button turns it to black on white. Before, the button got a little smaller, which was a second motion. The contract says that growth is the only motion.
- On a very wide screen the column of words gets wider than 28rem, so the words stay in proportion to the trunk.

## Findings that are open

These items are not rules of the design system. The user decides each one.

- The field and the button are less than 44 px high on a phone (about 42 px at 390 px wide, about 37 px at 320 px wide). A larger control pushed the note into the rings.
- The field is 118 units high with a radius of 16. The button is 120 units high with a radius of 17. These values are measurements of the comp.
- A problem shows as bold text only.

## Open decisions

- None.
