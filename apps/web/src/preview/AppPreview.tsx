import { type Account, birthdaysInMonth, DEFAULT_INKS, nextBirthday } from "@app/shared";
import type { ReactNode } from "react";
import crest from "../assets/plates/crest.png";
import { openAlbumId, useAlbumPage } from "../features/albums/AlbumPages.tsx";
import { birthdayLead, HomePage } from "../features/home/HomePage.tsx";
import { MembersPage } from "../features/members/MembersPage.tsx";
import { SettingsPage } from "../features/settings/SettingsPage.tsx";
import { LATER, LaterPage, NoPage } from "../features/shell/LaterPage.tsx";
import { Shell } from "../features/shell/Shell.tsx";
import { openStoryId, useStoryPage } from "../features/stories/StoryPages.tsx";
import { useTreePage } from "../features/tree/TreePages.tsx";
import { YouPage } from "../features/you/YouPage.tsx";
import { FixedRoutes } from "../lib/route.tsx";
import { SAMPLE_ALBUM_LIST, SAMPLE_ALBUMS } from "./sampleAlbums.ts";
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

const MEMBERS = [
  { id: "1", name: "Aoife McKinney", role: "member" },
  { id: "2", name: "Brigid Walsh", role: "member" },
  { id: "3", name: "Conor McKinney", role: "member" },
  { id: "4", name: "Máire McKinney", role: "member" },
  { id: "5", name: "Nora McKinney", role: "member" },
  { id: "6", name: "Peg Daly", role: "member" },
  { id: "7", name: "Seán McKinney", role: "admin" },
] as const;

/** The people on the sample tree. The home page shows their birthdays. */
const PEOPLE = SAMPLE_TREE.people;

/**
 * The pages for a member who is logged in, with sample data and no server.
 *
 * - `/?preview=app` shows the home page. `&page=/members` opens another page.
 * - `&state=new` shows a site with one member. `&state=full` shows sample events, photos and stories,
 *   which this version of the site does not have yet.
 * - `&role=admin` shows the pages of an admin. `&crest=none` shows a family with no crest.
 * - `&name=` sets the family name. `&member=` sets the name of the member.
 * - `&day=` sets the day of January 2027 that is today. `&hour=` sets the hour.
 * - `&page=/photos` shows the sample albums, `&page=/photos/a-dingle` an album and
 *   `&page=/photos/a-dingle/photo/f-pier` a photo. `&albums=none` shows a family with no albums.
 *   `&page=/photos/a-farm/share` shows an album that is shared with guests.
 * - `&page=/stories` shows the sample stories, `&page=/stories/s-hay` a story and
 *   `&page=/stories/s-hay/edit` the form. `&stories=none` shows a family with no stories.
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
  };
  const members = isNew ? MEMBERS.filter((member) => member.id === "7") : MEMBERS;

  const today = new Date(2027, 0, Number(query.get("day") ?? 8), Number(query.get("hour") ?? 19));
  const next = isNew ? null : nextBirthday(PEOPLE, 2027, 1, today.getDate());
  const birthday = next === null ? null : birthdayLead(next, today);

  const hasTree = query.get("tree") !== "empty";
  const sampleTree = hasTree ? SAMPLE_TREE : { people: [], parentLinks: [], partnerships: [] };
  const viewerPersonId = query.get("me") === "none" || !hasTree ? null : "p-nora";
  const stories = query.get("stories") === "none" || !hasTree ? [] : SAMPLE_STORY_LIST;
  const storyId = openStoryId(path);
  const storyPage = useStoryPage({
    path,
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
    },
  });
  const treePage = useTreePage({
    path,
    tree: sampleTree,
    viewerPersonId,
    stories,
    now: today,
    changes: hasTree ? SAMPLE_CHANGES : [],
    files: path.startsWith("/person/p-peg") ? SAMPLE_FILES : [],
    actions: {
      setPicture: (_id, picture) => pretend(picture.name),
      removePicture: () => pretend(),
      addFile: (_id, name) => pretend(name),
      removeFile: () => pretend(),
      // The preview saves nothing. After a new person, it opens a person of the sample tree.
      addPerson: (fields) => pretend(fields.givenName).then(() => "p-peg"),
      updatePerson: (_id, fields) => pretend(fields.givenName),
      removePerson: () => pretend(),
      setMe: () => pretend(),
      undo: () => pretend(),
    },
  });

  const albumId = openAlbumId(path);
  const albumPage = useAlbumPage({
    path,
    albums: query.get("albums") === "none" ? [] : SAMPLE_ALBUM_LIST,
    album:
      albumId === null ? "loading" : (SAMPLE_ALBUMS.find((one) => one.id === albumId) ?? "none"),
    // The preview saves nothing.
    actions: {
      create: (fields) => pretend(fields.name).then(() => "a-empty"),
      update: (_id, fields) => pretend(fields.name),
      remove: () => pretend(),
      restore: () => pretend(),
      addPhoto: (_id, photo) => pretend(photo.name),
      refresh: () => pretend(),
      setCaption: (_id, caption) => pretend(caption),
      setCover: () => pretend(),
      removePhoto: () => pretend(),
      restorePhoto: () => pretend(),
      share: () => pretend(),
      newPassword: () => pretend(),
      stopSharing: () => pretend(),
    },
  });

  let title = "Home";
  let page: ReactNode = (
    <HomePage
      memberName={account.name}
      today={today}
      firstSteps={isNew ? { addCrest: crestUrl === null, setPassword: !account.hasPassword } : null}
      lead={
        state === "full" && birthday !== null
          ? {
              ...birthday,
              name: "Granny Peg’s 90th",
              text: "Dingle, from 3 o’clock. 14 are going. The gold ring is the ninetieth.",
              onAnswer() {},
            }
          : birthday
      }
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
      memberCount={members.length}
    />
  );

  if (path === "/you") {
    title = "You";
    page = (
      <YouPage
        account={account}
        onName={pretend}
        onPassword={() => pretend()}
        onSignOut={async () => {
          await pretend();
          location.assign("/?preview=login");
        }}
      />
    );
  } else if (path === "/members") {
    title = "Family members";
    page = (
      <MembersPage
        myId={account.id}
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
  } else if (path === "/settings") {
    title = "Site settings";
    page = (
      <SettingsPage
        isAdmin={account.role === "admin"}
        familyName={familyName}
        crestUrl={crestUrl}
        onName={pretend}
        onCrest={(picture) => pretend(picture.name)}
      />
    );
  } else if (treePage !== null) {
    ({ title, page } = treePage);
  } else if (albumPage !== null) {
    ({ title, page } = albumPage);
  } else if (storyPage !== null) {
    ({ title, page } = storyPage);
  } else if (path !== "/") {
    const later = LATER[path as keyof typeof LATER];
    title = later?.title ?? "This page does not exist";
    page = later === undefined ? <NoPage /> : <LaterPage {...later} />;
  }

  return (
    <Shell
      familyName={familyName}
      crestUrl={crestUrl}
      inks={inks}
      memberName={account.name}
      title={title}
    >
      {page}
    </Shell>
  );
}
