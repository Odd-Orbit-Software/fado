---

version: 1
slug: "src-features-shell-shell-tsx"
primary_target: "src/features/shell/Shell.tsx"
related_targets: ["src/features/home/HomePage.tsx","src/features/you/YouPage.tsx","src/features/members/MembersPage.tsx","src/features/settings/SettingsPage.tsx","src/ui/Trunk.tsx","src/ui/ui.tsx"]
---

# Signed-in shell and home

## Scope

- Surface: all that a member sees after the login. The shell (the family, the menu with five places, the member), the home page "Today in the family", and the pages You, Family members and Site settings.
- Visitor mode: Operate.
- Audience: a relative of any age, often on a phone, often not technical.
- Job: see in a few seconds what is new or next in the family, then go to one of four places: Photos, Tree, Stories, Events.
- Tasks in this version: invite a relative, cancel an invite, change your name, set a password, sign out. An admin changes the family name and the crest.
- Content of the home page: a greeting with the first name of the member, and the next birthday with the trunk of that person. Below these are the birthdays of this month and the members. On a site with one member, the home page shows first steps. The newest photos and the newest story show only when the family has them.
- Constraints: Photos, Tree, Stories and Events are not built in this version. Their pages say so in one sentence. The home page shows a section only with real data. Sample events, albums and stories are only in the development preview.

## Decisions of the user (2026-12-23)

1. Layout: the user chose "Today in the family" for the home page. The instruction for the first screen was "what from a UX perspecive is best".
2. The user rejected the first build, black and white with boxes: "Im not very happy with the boxy impersonal style there, they lack personality and look very generic".
3. The user then chose "The tree on every page", "Two inks on white" and a menu drawn as a branch with leaves. The user rejected that build: "Im going to stop working on the current UI, Im really not happy with its direction. its too mishmashy, looks unprofessional and a bit child like. What I like is the tree ring motif, I want us to redesign things based on that. I want to avoid cliches."
4. The user asked for the work of "an independent professional design studio with a strong creative director", with one distinctive visual idea, typography as the primary tool, and no generic patterns.
5. From two full mock-ups, "The year ring" and "One ring for every year", the user chose the second: "lets go for 2 at the moment". The mock-up is `.impeccable/mocks/decision/one-ring.png`.

The pages before the login keep the ring composition that the user approved. They use the two typefaces of this direction.

## Direction contract

THESIS: Each person is a tree, and each year of a life is one ring. The site draws a person as a dated specimen of a trunk. It refuses the feed of a social network, the grid of cards, and decoration that has no meaning.

OWN-WORLD: The plate of a tree-ring laboratory and the catalogue of a museum. A white page, fine black line, and two colours from the family crest. The deep colour is for an action and for the open page. The bright colour is for now: the ring that the next birthday adds. Brygada 1918 for names, titles and stories. Commissioner for controls and short text. The layout, the menu and the controls are the usual ones.

STORY: The site greets the member by name and shows the trunk of the relative whose birthday is next. The member reads the day and the age, then the birthdays of the month and what is new. Each of the four places has its name in the menu. To invite a relative takes one field and one button.

FIRST VIEWPORT: Phone: the crest and the family name are at the top, with the initials of the member in a circle. Below them are "Good evening," and the first name in a large serif. Then comes the trunk of the person whose birthday is next. It has one fine ring for each year and a heavier ring each ten years. The years are on a diagonal line, and a gold ring is outside the bark. The trunk goes a little past the right edge. Then the day in the deep colour, the name of the event in the serif, and one sentence. A white bar at the bottom has five places with icons and words. Wide screen: the crest, the family name, the menu and the member are in a column on the left. The greeting and the event are on the left of the page and the trunk is large on the right.

SIGNATURE INTERACTION AND MOTION: When the home page opens, the trunk grows from the heart to the bark, one ring after another. The gold ring comes last. No other part of the site moves. A member who asks for less motion sees the full trunk at once.

FORM: "One ring for every year", position 1 of 7 on the ordered list, IMPECCABLE'S PICK. The roll assigned position 3, "The year ring", and the user chose position 1. seed:c707a1f6ea44e481

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
