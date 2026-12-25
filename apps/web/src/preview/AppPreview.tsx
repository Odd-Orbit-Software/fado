import {
  type Account,
  birthdaysInMonth,
  DEFAULT_INKS,
  dayOfDate,
  displayName,
  nextBirthday,
} from "@app/shared";
import type { ReactNode } from "react";
import crest from "../assets/plates/crest.png";
import { openAlbumId, useAlbumPage } from "../features/albums/AlbumPages.tsx";
import type { CommentActions, CommentHome } from "../features/comments/Comments.tsx";
import { openEventId, useEventPage } from "../features/events/EventPages.tsx";
import { homeEvents } from "../features/events/words.ts";
import { birthdayLead, HomePage } from "../features/home/HomePage.tsx";
import { MemberPage } from "../features/members/MemberPage.tsx";
import { type Member, MembersPage } from "../features/members/MembersPage.tsx";
import { openRecipeId, useRecipePage } from "../features/recipes/RecipePages.tsx";
import { SearchPage } from "../features/search/SearchPage.tsx";
import { RemovedPage, removedItems } from "../features/settings/RemovedPage.tsx";
import { SettingsPage } from "../features/settings/SettingsPage.tsx";
import { NoPage } from "../features/shell/LaterPage.tsx";
import { Shell } from "../features/shell/Shell.tsx";
import { openStoryId, useStoryPage } from "../features/stories/StoryPages.tsx";
import { TourGuide, type TourState, tourSteps } from "../features/tour/Tour.tsx";
import { useTreePage } from "../features/tree/TreePages.tsx";
import { WhoPage } from "../features/you/WhoPage.tsx";
import { YouPage } from "../features/you/YouPage.tsx";
import { FixedRoutes } from "../lib/route.tsx";
import { SAMPLE_ALBUM_LIST, SAMPLE_ALBUMS, samplePhotosOf } from "./sampleAlbums.ts";
import { SAMPLE_EVENT_LIST, SAMPLE_EVENTS } from "./sampleEvents.ts";
import { SAMPLE_RECIPE_LIST, SAMPLE_RECIPES } from "./sampleRecipes.ts";
import { SAMPLE_STORIES, SAMPLE_STORY_LIST } from "./sampleStories.ts";
import dingle1 from "./samples/dingle-1.webp";
import dingle2 from "./samples/dingle-2.webp";
import dingle3 from "./samples/dingle-3.webp";
import { SAMPLE_CHANGES, SAMPLE_FILES, SAMPLE_TREE } from "./sampleTree.ts";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Each request of the preview takes a moment. Text that starts with "fail" makes it fail. */
async function pretend(typed = "") {
  await wait(700);
  if (typed.startsWith("fail")) {
    throw new Error("We could not reach the site. Try again.");
  }
}

/** The comments of the samples. The photo of the pier and the story of the regatta have some. */
const sampleComments = (on: CommentHome): CommentActions => ({
  list: async () =>
    "recipeId" in on
      ? on.recipeId === "r-pudding"
        ? [
            {
              id: "c3",
              body: "Nana Kit put a silver sixpence in one of the two. Nobody knew which one.",
              byName: "Seán McKinney",
              createdAt: "2026-12-01T10:00:00Z",
              canRemove: false,
            },
            {
              id: "c4",
              body: "I made it with half the sugar this year. Do not tell Peg.",
              byName: "Nora McKinney",
              createdAt: "2027-01-03T10:00:00Z",
              canRemove: true,
            },
          ]
        : []
      : ("photoId" in on ? on.photoId === "f-pier" : on.storyId === "s-regatta")
        ? [
            {
              id: "c1",
              body: "That is the old pier, before the storm of 1982 took the end of it.",
              byName: "Seán McKinney",
              createdAt: "2026-12-29T10:00:00Z",
              canRemove: false,
            },
            {
              id: "c2",
              body: "Mam always said that the boat was green that year, not blue.\nWho has the other photo?",
              byName: "Nora McKinney",
              createdAt: "2027-01-03T10:00:00Z",
              canRemove: true,
            },
          ]
        : [],
  add: (body) => pretend(body),
  remove: () => pretend(),
});

const MEMBERS: readonly Member[] = [
  { id: "1", name: "Aoife McKinney", role: "member", phone: "", address: "" },
  {
    id: "2",
    name: "Brigid Walsh",
    role: "member",
    phone: "+353 87 555 0142",
    address: "12 Sea Road\nGalway",
    email: "brigid.walsh@example.com",
  },
  { id: "3", name: "Conor McKinney", role: "member", phone: "087 555 0117", address: "" },
  { id: "4", name: "Máire McKinney", role: "member", phone: "", address: "" },
  { id: "5", name: "Nora McKinney", role: "member", phone: "", address: "" },
  {
    id: "6",
    name: "Peg Daly",
    role: "member",
    phone: "066 555 0193",
    address: "4 Strand Street\nDingle\nCo. Kerry",
  },
  { id: "7", name: "Seán McKinney", role: "admin", phone: "", address: "" },
];

/** The people on the sample tree. The home page shows their birthdays. */
const PEOPLE = SAMPLE_TREE.people;

/**
 * The pages for a member who is logged in, with sample data and no server.
 *
 * - `/?preview=app` shows the home page. `&page=/members` opens another page.
 * - `&state=new` shows a site with one member. `&state=full` shows the home page with sample events,
 *   photos and stories.
 * - `&page=/settings&role=admin&gedcom=checked` shows the answer of the site for a GEDCOM file.
 * - `&page=/members/6&role=admin` shows what an admin can do for one member.
 * - `&page=/settings/removed&role=admin` shows the removed things. `&removed=none` shows none.
 * - `&page=/search&q=peg` shows the search with results. `&q=xyz` shows a search with none.
 * - `&page=/person/p-peg/ask/1958` shows the form that asks a member for a story.
 * - `&page=/events/calendar` shows the address of the family calendar. `&feed=none` shows none.
 * - `&page=/person/p-peg/couple/p-joe` shows the form for the facts of a couple.
 * - `&page=/you&install=ask` shows the button that puts the site on the device. `&install=done` shows no section.
 * - `&page=/you&contact=set` shows the contact details of the member.
 * - `&tour=offer` shows the offer of the tour. `&tour=1` shows its first step, and so on.
 * - `&page=/events` shows the sample events, `&page=/events/e-peg` an event and
 *   `&page=/events/e-peg/edit` the form. `&events=none` shows a family with no events.
 * - `&role=admin` shows the pages of an admin. `&crest=none` shows a family with no crest.
 * - `&name=` sets the family name. `&member=` sets the name of the member.
 * - `&day=` sets the day of January 2027 that is today. `&hour=` sets the hour.
 * - `&page=/photos` shows the sample albums, `&page=/photos/a-dingle` an album and
 *   `&page=/photos/a-dingle/photo/f-pier` a photo. `&albums=none` shows a family with no albums.
 *   `&page=/photos/a-farm/share` shows an album that is shared with guests.
 * - `&page=/stories` shows the sample stories, `&page=/stories/s-hay` a story and
 *   `&page=/stories/s-hay/edit` the form. `&stories=none` shows a family with no stories.
 * - `&page=/recipes` shows the sample recipes, `&page=/recipes/r-pudding` a recipe,
 *   `&page=/recipes/r-pudding/cook` the page for the kitchen and `&page=/recipes/r-pudding/edit` the form.
 *   `&page=/recipes/ask` asks a member for a recipe. `&recipes=none` shows a family with no recipes.
 * - `&page=/tree` shows the sample tree and `&page=/person/p-peg` a person. `&tree=empty` shows a tree
 *   with no people. `&me=none` shows the tree to a member who did not say which person they are.
 */
export function AppPreview() {
  const query = new URLSearchParams(location.search);
  const path = query.get("page") ?? "/";
  function hrefFor(to: string) {
    const next = new URLSearchParams(query);
    next.set("page", to);
    return `/?${next}`;
  }
  return (
    <FixedRoutes path={path} hrefFor={hrefFor}>
      <Pages query={query} path={path} />
    </FixedRoutes>
  );
}

function Pages({ query, path }: { query: URLSearchParams; path: string }) {
  const state = query.get("state") ?? "quiet";
  const isNew = state === "new";
  const familyName = query.get("name") ?? "The McKinney Family";
  const crestUrl = query.get("crest") === "none" ? null : crest;
  // The inks that the server finds in the sample crest.
  const inks = crestUrl === null ? DEFAULT_INKS : { deep: "#016120", bright: "#edc502" };
  const account: Account = {
    id: isNew ? "7" : "5",
    email: "nora.mckinney@example.com",
    name: query.get("member") ?? (isNew ? "Seán McKinney" : "Nora McKinney"),
    role: isNew || query.get("role") === "admin" ? "admin" : "member",
    hasPassword: query.get("password") === "set",
    eventMail: true,
    digestMail: true,
    phone: query.get("contact") === "set" ? "087 555 0164" : "",
    address: query.get("contact") === "set" ? "7 Main Street\nDingle\nCo. Kerry" : "",
    showEmail: false,
    needsTour: false,
  };
  // A member sees their own contact details and their own email address in the list.
  const shown = (isNew ? MEMBERS.filter((member) => member.id === "7") : MEMBERS).map((member) =>
    member.id === account.id
      ? { ...member, phone: account.phone, address: account.address, email: account.email }
      : member,
  );
  // An admin gets each email address, as on the real site.
  const members: readonly Member[] =
    account.role === "admin"
      ? shown.map((member) => ({
          ...member,
          role: member.id === account.id ? "admin" : member.role,
          email: `${member.name.toLowerCase().replace(/\s+/g, ".").replace("á", "a")}@example.com`,
          joinedAt: "2026-11-02T10:00:00Z",
        }))
      : shown;

  const today = new Date(2027, 0, Number(query.get("day") ?? 8), Number(query.get("hour") ?? 19));
  const next = isNew ? null : nextBirthday(PEOPLE, 2027, 1, today.getDate());
  const birthday = next === null ? null : birthdayLead(next, today);

  const hasTree = query.get("tree") !== "empty";
  const sampleTree = hasTree ? SAMPLE_TREE : { people: [], parentLinks: [], partnerships: [] };
  const viewerPersonId = query.get("me") === "none" || !hasTree ? null : "p-nora";
  const stories = query.get("stories") === "none" || !hasTree ? [] : SAMPLE_STORY_LIST;
  const recipes = query.get("recipes") === "none" || !hasTree ? [] : SAMPLE_RECIPE_LIST;
  const recipeId = openRecipeId(path);
  const recipePage = useRecipePage({
    path,
    recipes,
    recipe:
      recipeId === null ? "loading" : (SAMPLE_RECIPES.find((one) => one.id === recipeId) ?? "none"),
    stories,
    tree: sampleTree,
    members: members.filter((one) => one.id !== account.id),
    viewerPersonId,
    now: today,
    // The preview saves nothing. After a new recipe, it opens a recipe of the sample family.
    actions: {
      create: (fields) => pretend(fields.title).then(() => "r-pudding"),
      update: (_id, fields) => pretend(fields.title),
      putBack: () => pretend(),
      remove: () => pretend(),
      restore: () => pretend(),
      addPhoto: () => pretend(),
      addRecording: (_id, _sound, name) => pretend(name),
      removeRecording: () => pretend(),
      restoreRecording: () => pretend(),
      refresh: () => pretend(),
      setCaption: () => pretend(),
      setPeople: () => pretend(),
      removePhoto: () => pretend(),
      restorePhoto: () => pretend(),
      comments: sampleComments,
      addToStory: () => pretend(),
      removeFromStory: () => pretend(),
      ask: (question) =>
        pretend(question.question).then(
          () => members.find((one) => one.id === question.toAccountId)?.name ?? "The member",
        ),
    },
  });
  const storyId = openStoryId(path);
  const storyPage = useStoryPage({
    path,
    recipes,
    stories,
    story:
      storyId === null ? "loading" : (SAMPLE_STORIES.find((one) => one.id === storyId) ?? "none"),
    tree: sampleTree,
    viewerPersonId,
    now: today,
    // The preview saves nothing. After a new story, it opens a story of the sample family.
    actions: {
      create: (fields) => pretend(fields.title).then(() => "s-hay"),
      update: (_id, fields) => pretend(fields.title),
      putBack: () => pretend(),
      remove: () => pretend(),
      restore: () => pretend(),
      addPhoto: () => pretend(),
      addRecording: (_id, _sound, name) => pretend(name),
      removeRecording: () => pretend(),
      restoreRecording: () => pretend(),
      refresh: () => pretend(),
      setCaption: () => pretend(),
      setPeople: () => pretend(),
      removePhoto: () => pretend(),
      restorePhoto: () => pretend(),
      comments: sampleComments,
      addRecipe: () => pretend(),
      removeRecipe: () => pretend(),
    },
  });
  const treePage = useTreePage({
    path,
    tree: sampleTree,
    memberName: account.name,
    viewerPersonId,
    stories,
    recipes,
    now: today,
    changes: hasTree ? SAMPLE_CHANGES : [],
    files: path.startsWith("/person/p-peg") ? SAMPLE_FILES : [],
    photos: samplePhotosOf(/^\/person\/([^/]+)/.exec(path)?.[1] ?? ""),
    members: members.filter((one) => one.id !== account.id),
    actions: {
      setCouple: () => pretend(),
      removeCouple: () => pretend().then(() => "a9"),
      removeParents: () => pretend().then(() => "a9"),
      askStory: (_id, question) =>
        pretend(question.question).then(
          () => members.find((one) => one.id === question.toAccountId)?.name ?? "The member",
        ),
      setPicture: (_id, picture) => pretend(picture.name),
      removePicture: () => pretend(),
      addFile: (_id, name) => pretend(name),
      removeFile: () => pretend(),
      // The preview saves nothing. After a new person, it opens a person of the sample tree.
      addPerson: (fields) => pretend(fields.givenName).then(() => "p-peg"),
      updatePerson: (_id, fields) => pretend(fields.givenName),
      removePerson: () => pretend(),
      linkPerson: () => pretend(),
      mergePeople: () => pretend(),
      setMe: () => pretend(),
      addDate: () => pretend(),
      updateDate: () => pretend(),
      removeDate: () => pretend(),
      undo: () => pretend(),
    },
  });

  const todayDay = dayOfDate(today);
  const events = query.get("events") === "none" || isNew ? [] : SAMPLE_EVENT_LIST;
  const eventId = openEventId(path);
  const eventPage = useEventPage({
    path,
    events,
    event:
      eventId === null ? "loading" : (SAMPLE_EVENTS.find((one) => one.id === eventId) ?? "none"),
    tree: sampleTree,
    today: todayDay,
    calendarHref: () => "#",
    feed: {
      url:
        query.get("feed") === "none"
          ? null
          : "https://mckinney.example/api/calendar/Zk3vQ8mT1xY7bN4cR9pL2sW6dH0fJ5gA8uE3iO1kM7q.ics",
    },
    // The preview saves nothing. After a new event, it opens an event of the sample family.
    actions: {
      makeFeed: () => pretend(),
      stopFeed: () => pretend(),
      create: (fields) => pretend(fields.title).then(() => "e-peg"),
      update: (_id, fields) => pretend(fields.title),
      remove: () => pretend(),
      restore: () => pretend(),
      answer: () => pretend(),
    },
  });
  // The home page of the full site shows the events. The quiet site shows the next birthday.
  const home = homeEvents({
    events: state === "full" ? events : [],
    today: todayDay,
    birthday:
      next === null || birthday === null
        ? null
        : {
            lead: birthday,
            date: `${next.year}-${String(next.month).padStart(2, "0")}-${String(next.day).padStart(2, "0")}`,
          },
    onAnswer() {},
  });

  const albumId = openAlbumId(path);
  const albumPage = useAlbumPage({
    path,
    albums: query.get("albums") === "none" ? [] : SAMPLE_ALBUM_LIST,
    album:
      albumId === null ? "loading" : (SAMPLE_ALBUMS.find((one) => one.id === albumId) ?? "none"),
    // The preview saves nothing.
    tree: sampleTree,
    viewerPersonId,
    now: today,
    actions: {
      create: (fields) => pretend(fields.name).then(() => "a-empty"),
      update: (_id, fields) => pretend(fields.name),
      remove: () => pretend(),
      restore: () => pretend(),
      addPhoto: (_id, photo) => pretend(photo.name),
      refresh: () => pretend(),
      setCaption: (_id, caption) => pretend(caption),
      setPeople: () => pretend(),
      setCover: () => pretend(),
      removePhoto: () => pretend(),
      restorePhoto: () => pretend(),
      comments: sampleComments,
      share: () => pretend(),
      newPassword: () => pretend(),
      stopSharing: () => pretend(),
    },
  });

  // The address of the preview keeps the step of the tour, because each link loads the page again.
  const typedTour = query.get("tour");
  const tour: TourState =
    typedTour === null
      ? null
      : typedTour === "offer"
        ? "offer"
        : Math.max(0, Number(typedTour) - 1);
  const steps = tourSteps({
    personPath: hasTree ? `/person/${viewerPersonId ?? "p-peg"}` : null,
  });
  function changeTour(next: TourState, to?: string) {
    const address = new URLSearchParams(query);
    if (next === null) {
      address.delete("tour");
    } else {
      address.set("tour", next === "offer" ? "offer" : String(next + 1));
    }
    address.set("page", to ?? path);
    location.assign(`/?${address}`);
  }

  let title = "Home";
  let page: ReactNode = (
    <HomePage
      memberName={account.name}
      today={today}
      needsWho={hasTree && viewerPersonId === null}
      firstSteps={isNew ? { addCrest: crestUrl === null, setPassword: !account.hasPassword } : null}
      lead={home.lead}
      events={home.rows}
      birthdays={isNew ? [] : birthdaysInMonth(PEOPLE, 2027, 1)}
      album={
        state === "full"
          ? {
              name: "Summer in Dingle",
              text: "1978. 10 photos.",
              to: "/photos/a-dingle",
              pictures: [
                { url: dingle1, alt: "Three children on a harbour wall" },
                { url: dingle2, alt: "A man and a dog beside a hay cart" },
                { url: dingle3, alt: "A family at a table beside the harbour" },
              ],
            }
          : null
      }
      story={
        state === "full"
          ? {
              name: "Granny Hannah’s brown bread",
              text: "Nobody has the recipe, because there never was one. Hannah measured the flour with her hand and the buttermilk with her eye.",
              by: "Máire McKinney wrote it on 30 December 2026.",
              to: "/stories/s-bread",
            }
          : null
      }
      recipe={
        state === "full"
          ? {
              name: "Ragù for Sunday",
              text: "300 g beef mince, 150 g pancetta, in small pieces, 1 onion, 1 carrot, 1 stick of celery and 4 more",
              by: "Nora McKinney added it on 4 January 2027.",
              to: "/recipes/r-ragu",
            }
          : null
      }
      memberCount={members.length}
    />
  );

  if (path === "/you/tree") {
    title = "You on the tree";
    page = (
      <WhoPage
        memberName={query.get("name") ?? account.name}
        tree={sampleTree}
        viewerPersonId={viewerPersonId}
        now={today}
        onSetMe={() => pretend()}
      />
    );
  } else if (path === "/you") {
    title = "You";
    page = (
      <YouPage
        account={account}
        treeName={viewerPersonId === null ? null : "Nora McKinney"}
        install={{
          isInstalled: query.get("install") === "done",
          canAsk: query.get("install") === "ask",
          ask: () => pretend().then(() => true),
        }}
        onName={pretend}
        onPassword={() => pretend()}
        onEmail={pretend}
        onContact={() => pretend()}
        onEventMail={() => pretend()}
        onDigestMail={() => pretend()}
        onTour={() => changeTour(0, "/")}
        onSignOut={async () => {
          await pretend();
          location.assign("/?preview=login");
        }}
      />
    );
  } else if (/^\/members\/[^/]+$/.test(path)) {
    const member = members.find((one) => `/members/${one.id}` === path) ?? null;
    title = member?.name ?? "Family members";
    page = (
      <MemberPage
        member={member}
        isMe={member?.id === account.id}
        onEmail={pretend}
        onRole={() => pretend()}
        onRemove={() => pretend()}
      />
    );
  } else if (path === "/members") {
    title = "Family members";
    page = (
      <MembersPage
        myId={account.id}
        canManage={account.role === "admin"}
        members={members}
        invites={
          isNew
            ? []
            : [
                {
                  id: "i1",
                  email: "tom.daly@example.com",
                  invitedByName: "Nora McKinney",
                  expiresAt: "2027-01-06T12:00:00Z",
                  canCancel: true,
                },
                {
                  id: "i2",
                  email: "kathleen.walsh-oshaughnessy@example.com",
                  invitedByName: "Seán McKinney",
                  expiresAt: "2027-01-11T12:00:00Z",
                  canCancel: account.role === "admin",
                },
              ]
        }
        onInvite={pretend}
        onCancel={() => pretend()}
      />
    );
  } else if (path === "/search") {
    title = "Search";
    const typed = query.get("q");
    page = (
      <SearchPage
        {...(typed === null ? {} : { startText: typed })}
        onFind={async (text) => {
          await pretend();
          return text.toLowerCase().startsWith("x")
            ? { people: [], stories: [], recipes: [], albums: [], photos: [], events: [] }
            : {
                people: PEOPLE.filter((one) =>
                  /peg|margaret/i.test(`${one.givenName} ${one.knownAs}`),
                )
                  .slice(0, 3)
                  .map((one) => ({
                    id: one.id,
                    name: displayName(one),
                    birthDate: one.birthDate,
                    deathDate: one.deathDate,
                    isLiving: one.isLiving,
                  })),
                stories: [
                  {
                    id: "s-regatta",
                    title: "The night of the regatta",
                    date: "1958-08",
                    text: "…and Peg rowed the last length with one oar, because the other was in the harbour. Nobody in Dingle forgot it, and she did not let them…",
                  },
                  {
                    id: "s-hay",
                    title: "The day the hay shed burned",
                    date: "1976-08",
                    text: "Peg saw the smoke first, from the kitchen window.",
                  },
                ],
                recipes: [
                  {
                    id: "r-tart",
                    title: "Apple tart",
                    text: "Peg rolls one half of the pastry on a plate. Slice the apples on it and add the sugar and the cloves.",
                  },
                ],
                albums: [{ id: "a-dingle", name: "Dingle, summer 1978", date: "1978-07" }],
                photos: [
                  {
                    id: "f-pier",
                    caption: "Peg and the children on the harbour wall",
                    to: "/photos/a-dingle/photo/f-pier",
                    from: "Dingle, summer 1978",
                    smallUrl: dingle1,
                  },
                ],
                events: [
                  { id: "e-peg", title: "Peg’s 90th birthday", date: "2027-01-16", time: "15:00" },
                ],
              };
        }}
      />
    );
  } else if (path === "/settings/removed") {
    title = "Removed things";
    page = (
      <RemovedPage
        items={
          query.get("removed") === "none"
            ? []
            : removedItems({
                albums: [
                  {
                    id: "r1",
                    name: "Christmas 2025",
                    date: "2025-12",
                    removedAt: "2027-01-03T10:00:00Z",
                    photos: 24,
                  },
                ],
                photos: [
                  {
                    id: "r2",
                    caption: "The pier at low tide",
                    removedAt: "2027-01-06T10:00:00Z",
                    from: "Dingle, summer 1978",
                    home: "album",
                    smallUrl: dingle1,
                  },
                  {
                    id: "r3",
                    caption: null,
                    removedAt: "2027-01-02T10:00:00Z",
                    from: "The night of the regatta",
                    home: "story",
                    smallUrl: dingle2,
                  },
                ],
                stories: [
                  {
                    id: "r4",
                    title: "The day the hay shed burned",
                    date: "1976-08",
                    removedAt: "2026-12-28T10:00:00Z",
                  },
                ],
                recordings: [
                  {
                    id: "r6",
                    name: "Joe sings at the wedding",
                    removedAt: "2027-01-05T10:00:00Z",
                    from: "The night of the regatta",
                    home: "story",
                  },
                ],
                recipes: [{ id: "r7", title: "Porridge bread", removedAt: "2027-01-04T10:00:00Z" }],
                events: [
                  {
                    id: "r5",
                    title: "Sunday dinner at Nora’s",
                    date: "2027-01-17",
                    removedAt: "2027-01-07T10:00:00Z",
                  },
                ],
              })
        }
        onPutBack={() => pretend()}
        onDelete={() => pretend()}
      />
    );
  } else if (path === "/settings") {
    title = "Site settings";
    page = (
      <SettingsPage
        isAdmin={account.role === "admin"}
        familyName={familyName}
        crestUrl={crestUrl}
        onName={pretend}
        onCrest={(picture) => pretend(picture.name)}
        onGedcom={(_file, check) =>
          pretend().then(() => ({
            people: 412,
            couples: 131,
            noName: 3,
            isOldSet: false,
            ...(check ? { onTree: 17 } : {}),
          }))
        }
        checkedGedcom={
          query.get("gedcom") === "checked"
            ? { people: 412, couples: 131, noName: 3, isOldSet: true, onTree: 17 }
            : null
        }
      />
    );
  } else if (treePage !== null) {
    ({ title, page } = treePage);
  } else if (albumPage !== null) {
    ({ title, page } = albumPage);
  } else if (storyPage !== null) {
    ({ title, page } = storyPage);
  } else if (recipePage !== null) {
    ({ title, page } = recipePage);
  } else if (eventPage !== null) {
    ({ title, page } = eventPage);
  } else if (path !== "/") {
    title = "This page does not exist";
    page = <NoPage />;
  }

  return (
    <Shell
      familyName={familyName}
      crestUrl={crestUrl}
      inks={inks}
      memberName={account.name}
      title={title}
      guide={
        tour === null ? null : (
          <TourGuide state={tour} memberName={account.name} steps={steps} onState={changeTour} />
        )
      }
    >
      {page}
    </Shell>
  );
}
