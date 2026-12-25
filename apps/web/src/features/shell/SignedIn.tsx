import {
  type Account,
  birthdaysInMonth,
  dayOfDate,
  displayName,
  type Inks,
  nextBirthday,
} from "@app/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { api, client } from "../../api.ts";
import { useInstall } from "../../lib/install.ts";
import { toProblem } from "../../lib/problem.ts";
import { BrowserRoutes, useGo, usePath } from "../../lib/route.tsx";
import { saveFile, savePhoto, savePicture, saveRecording, sendGedcom } from "../../lib/upload.ts";
import { isAlbumPath, openAlbumId, useAlbumPage } from "../albums/AlbumPages.tsx";
import { albumLine } from "../albums/words.ts";
import type { CommentActions, CommentHome } from "../comments/Comments.tsx";
import { FEED_PATH, isEventPath, openEventId, useEventPage } from "../events/EventPages.tsx";
import { homeEvents } from "../events/words.ts";
import { birthdayLead, HomePage } from "../home/HomePage.tsx";
import { MemberPage } from "../members/MemberPage.tsx";
import { MembersPage } from "../members/MembersPage.tsx";
import {
  isRecipeAskPath,
  isRecipePath,
  openRecipeId,
  useRecipePage,
} from "../recipes/RecipePages.tsx";
import { SearchPage } from "../search/SearchPage.tsx";
import { type RemovedItem, RemovedPage, removedItems } from "../settings/RemovedPage.tsx";
import { SettingsPage } from "../settings/SettingsPage.tsx";
import { saveCrest } from "../setup/SetupScreen.tsx";
import { isStoryPath, openStoryId, useStoryPage } from "../stories/StoryPages.tsx";
import { dayWords } from "../stories/words.ts";
import { TourGuide, type TourState, tourSteps } from "../tour/Tour.tsx";
import { isTreePath, openPersonId, useTreePage } from "../tree/TreePages.tsx";
import { WhoPage } from "../you/WhoPage.tsx";
import { YouPage } from "../you/YouPage.tsx";
import { NoPage } from "./LaterPage.tsx";
import { Shell } from "./Shell.tsx";

type Family = { name: string; crestUrl: string | null; inks: Inks };

/** Sends a request and changes an error from the server into a sentence for a relative. */
const ask = <T,>(request: Promise<T>) =>
  request.catch((error: unknown) => {
    throw toProblem(error);
  });

const TOUR_KEY = "tour";
const WHO_KEY = "who";

/** True when this tab of the browser already asked the new member who they are on the tree. */
function wasAskedWho() {
  try {
    return sessionStorage.getItem(WHO_KEY) !== null;
  } catch {
    return false;
  }
}

function keepAskedWho() {
  try {
    sessionStorage.setItem(WHO_KEY, "1");
  } catch {
    // The page keeps the fact itself until the member loads the site again.
  }
}

/** The state of the tour that this tab of the browser keeps. Null when it keeps none. */
function readTour(): TourState {
  try {
    const kept = sessionStorage.getItem(TOUR_KEY);
    return kept === null ? null : kept === "offer" ? "offer" : Number(kept) || 0;
  } catch {
    return null;
  }
}

function keepTour(state: TourState) {
  try {
    if (state === null) {
      sessionStorage.removeItem(TOUR_KEY);
    } else {
      sessionStorage.setItem(TOUR_KEY, String(state));
    }
  } catch {
    // A browser that keeps nothing still shows the tour until the member loads the page again.
  }
}

/** The site for a member who is logged in, connected to the server. */
export function SignedIn({ family, account }: { family: Family; account: Account }) {
  return (
    <BrowserRoutes>
      <Pages family={family} account={account} />
    </BrowserRoutes>
  );
}

function Pages({ family, account }: { family: Family; account: Account }) {
  const path = usePath();
  const go = useGo();
  const queryClient = useQueryClient();
  const isHome = path === "/";
  // A new member gets the offer of the tour. The step stays in the browser, so a reload keeps it.
  const [tour, setTour] = useState<TourState>(
    () => readTour() ?? (account.needsTour ? "offer" : null),
  );
  const members = useQuery({
    ...api.family.members.queryOptions(),
    enabled:
      isHome ||
      path.startsWith("/members") ||
      /^\/person\/[^/]+\/ask/.test(path) ||
      isRecipeAskPath(path),
  });
  const removed = useQuery({
    ...api.bin.list.queryOptions(),
    enabled: path === "/settings/removed" && account.role === "admin",
  });
  const invites = useQuery({ ...api.invite.listOpen.queryOptions(), enabled: path === "/members" });
  const tree = useQuery({
    ...api.tree.get.queryOptions(),
    enabled:
      isHome ||
      isTreePath(path) ||
      isStoryPath(path) ||
      isRecipePath(path) ||
      isEventPath(path) ||
      isAlbumPath(path) ||
      path.startsWith("/you") ||
      tour !== null,
  });
  const events = useQuery({
    ...api.event.list.queryOptions(),
    enabled: isHome || isEventPath(path),
  });
  const install = useInstall();
  const eventId = openEventId(path);
  const feed = useQuery({ ...api.event.feed.queryOptions(), enabled: path === FEED_PATH });
  const event = useQuery({
    ...api.event.get.queryOptions({ id: eventId ?? "" }),
    enabled: eventId !== null,
    retry: false,
  });
  const stories = useQuery({
    ...api.story.list.queryOptions(),
    enabled: isHome || isTreePath(path) || isStoryPath(path) || isRecipePath(path),
  });
  const recipes = useQuery({
    ...api.recipe.list.queryOptions(),
    enabled: isHome || isTreePath(path) || isStoryPath(path) || isRecipePath(path),
  });
  const recipeId = openRecipeId(path);
  const recipe = useQuery({
    ...api.recipe.get.queryOptions({ id: recipeId ?? "" }),
    enabled: recipeId !== null,
    retry: false,
  });
  const storyId = openStoryId(path);
  const story = useQuery({
    ...api.story.get.queryOptions({ id: storyId ?? "" }),
    enabled: storyId !== null,
    retry: false,
  });
  const changes = useQuery({
    ...api.tree.history.queryOptions({ limit: 8 }),
    enabled: path === "/tree",
  });

  const albums = useQuery({
    ...api.album.list.queryOptions(),
    enabled: isHome || path === "/photos",
  });
  const albumId = openAlbumId(path);
  const album = useQuery({
    ...api.album.get.queryOptions({ id: albumId ?? "" }),
    enabled: albumId !== null,
    retry: false,
  });
  const personId = openPersonId(path);
  const personPhotos = useQuery({
    ...api.album.ofPerson.queryOptions({ personId: personId ?? "" }),
    enabled: personId !== null,
  });
  const files = useQuery({
    ...api.tree.files.queryOptions({ personId: personId ?? "" }),
    enabled: personId !== null && tree.data?.people.some((one) => one.id === personId) === true,
  });

  const refresh = (queryKey: readonly unknown[]) => queryClient.invalidateQueries({ queryKey });
  const refreshTree = () =>
    Promise.all([
      refresh(api.tree.get.queryKey()),
      refresh(api.tree.history.queryKey()),
      refresh(api.tree.files.queryKey()),
    ]);
  const refreshAlbums = () =>
    Promise.all([
      refresh(api.album.list.queryKey()),
      refresh(api.album.get.queryKey()),
      refresh(api.album.ofPerson.queryKey()),
    ]);
  /** Does an action on the albums, then gets the albums again. */
  const change = async (request: Promise<unknown>) => {
    await ask(request);
    await refreshAlbums();
  };
  /** The comments of one photo, one story or one recipe. */
  const comments = (on: CommentHome): CommentActions => ({
    list: () => ask(queryClient.fetchQuery({ ...api.comment.list.queryOptions(on), staleTime: 0 })),
    add: async (body) => {
      await ask(client.comment.add.mutate({ on, body }));
    },
    remove: async (id) => {
      await ask(client.comment.remove.mutate({ id }));
    },
  });
  const albumPage = useAlbumPage({
    path,
    albums: albums.data ?? (albums.isError ? "problem" : "loading"),
    // The album stays on the page after a member removes it, so the page can offer to put it back.
    album:
      albumId === null
        ? "loading"
        : (album.data ??
          (album.isError
            ? album.error.data?.code === "NOT_FOUND" || album.error.data?.code === "BAD_REQUEST"
              ? "none"
              : "problem"
            : "loading")),
    tree: tree.data ?? (tree.isError ? "problem" : "loading"),
    viewerPersonId: tree.data?.viewerPersonId ?? null,
    now: new Date(),
    actions: {
      async create(fields) {
        const created = await ask(client.album.create.mutate(fields));
        await refresh(api.album.list.queryKey());
        return created.id;
      },
      update: (id, fields) => change(client.album.update.mutate({ id, ...fields })),
      async remove(id) {
        await ask(client.album.remove.mutate({ id }));
        await refresh(api.album.list.queryKey());
      },
      restore: (id) => change(client.album.restore.mutate({ id })),
      async addPhoto(id, photo) {
        await savePhoto(id, photo);
      },
      async refresh() {
        await refreshAlbums();
      },
      setCaption: (photoId, caption) =>
        change(client.album.setCaption.mutate({ photoId, caption })),
      setPeople: (photoId, people) =>
        change(client.album.setPhotoPeople.mutate({ photoId, people })),
      setCover: (id, photoId) => change(client.album.setCover.mutate({ id, photoId })),
      removePhoto: (photoId) => change(client.album.removePhoto.mutate({ photoId })),
      restorePhoto: (photoId) => change(client.album.restorePhoto.mutate({ photoId })),
      comments,
      share: (id) => change(client.album.share.mutate({ id })),
      newPassword: (id) => change(client.album.newPassword.mutate({ id })),
      stopSharing: (id) => change(client.album.stopSharing.mutate({ id })),
    },
  });

  /** Does an action on the stories, then gets the stories again. */
  const changeStory = async (request: Promise<unknown>) => {
    await ask(request);
    await Promise.all([
      refresh(api.story.list.queryKey()),
      refresh(api.story.get.queryKey()),
      refresh(api.album.ofPerson.queryKey()),
    ]);
  };
  /** Does an action on the recipes, then gets the recipes again. A story shows its recipes. */
  const changeRecipe = async (request: Promise<unknown>) => {
    await ask(request);
    await Promise.all([
      refresh(api.recipe.list.queryKey()),
      refresh(api.recipe.get.queryKey()),
      refresh(api.story.get.queryKey()),
      refresh(api.album.ofPerson.queryKey()),
    ]);
  };
  const recipePage = useRecipePage({
    path,
    recipes: recipes.data ?? (recipes.isError ? "problem" : "loading"),
    // The recipe stays on the page after a member removes it, so the page can offer to put it back.
    recipe:
      recipeId === null
        ? "loading"
        : (recipe.data ??
          (recipe.isError
            ? recipe.error.data?.code === "NOT_FOUND" || recipe.error.data?.code === "BAD_REQUEST"
              ? "none"
              : "problem"
            : "loading")),
    stories: stories.data ?? [],
    tree: tree.data ?? (tree.isError ? "problem" : "loading"),
    members: members.data?.filter((one) => one.id !== account.id) ?? null,
    viewerPersonId: tree.data?.viewerPersonId ?? null,
    now: new Date(),
    actions: {
      async create(fields) {
        const created = await ask(client.recipe.create.mutate(fields));
        await refresh(api.recipe.list.queryKey());
        return created.id;
      },
      update: (id, fields) => changeRecipe(client.recipe.update.mutate({ id, ...fields })),
      putBack: (id, versionId) => changeRecipe(client.recipe.putBack.mutate({ id, versionId })),
      async remove(id) {
        await ask(client.recipe.remove.mutate({ id }));
        await refresh(api.recipe.list.queryKey());
      },
      restore: (id) => changeRecipe(client.recipe.restore.mutate({ id })),
      addPhoto: async (id, photo) => {
        await savePhoto(id, photo, "recipe");
      },
      async addRecording(id, sound, name) {
        await saveRecording(id, sound, name, "recipe");
        await refresh(api.recipe.get.queryKey());
      },
      // The row of the recording stays on the page, so the member can put the recording back.
      async removeRecording(id) {
        await ask(client.story.removeRecording.mutate({ id }));
      },
      async restoreRecording(id) {
        await ask(client.story.restoreRecording.mutate({ id }));
      },
      refresh: async () => {
        await refresh(api.recipe.get.queryKey());
      },
      setCaption: (photoId, caption) =>
        changeRecipe(client.album.setCaption.mutate({ photoId, caption })),
      setPeople: (photoId, people) =>
        changeRecipe(client.album.setPhotoPeople.mutate({ photoId, people })),
      removePhoto: (photoId) => changeRecipe(client.album.removePhoto.mutate({ photoId })),
      restorePhoto: (photoId) => changeRecipe(client.album.restorePhoto.mutate({ photoId })),
      comments,
      addToStory: (id, toStoryId) =>
        changeRecipe(client.recipe.addToStory.mutate({ recipeId: id, storyId: toStoryId })),
      removeFromStory: (id, fromStoryId) =>
        changeRecipe(client.recipe.removeFromStory.mutate({ recipeId: id, storyId: fromStoryId })),
      async ask(question) {
        return (await ask(client.recipe.ask.mutate(question))).toName;
      },
    },
  });
  const storyPage = useStoryPage({
    path,
    recipes: recipes.data ?? [],
    stories: stories.data ?? (stories.isError ? "problem" : "loading"),
    story:
      storyId === null
        ? "loading"
        : (story.data ??
          (story.isError
            ? story.error.data?.code === "NOT_FOUND" || story.error.data?.code === "BAD_REQUEST"
              ? "none"
              : "problem"
            : "loading")),
    tree: tree.data ?? (tree.isError ? "problem" : "loading"),
    viewerPersonId: tree.data?.viewerPersonId ?? null,
    now: new Date(),
    actions: {
      async create(fields) {
        const created = await ask(client.story.create.mutate(fields));
        await refresh(api.story.list.queryKey());
        return created.id;
      },
      update: (id, fields) => changeStory(client.story.update.mutate({ id, ...fields })),
      putBack: (id, versionId) => changeStory(client.story.putBack.mutate({ id, versionId })),
      async remove(id) {
        await ask(client.story.remove.mutate({ id }));
        await refresh(api.story.list.queryKey());
      },
      restore: (id) => changeStory(client.story.restore.mutate({ id })),
      addPhoto: async (id, photo) => {
        await savePhoto(id, photo, "story");
      },
      async addRecording(id, sound, name) {
        await saveRecording(id, sound, name);
        await refresh(api.story.get.queryKey());
      },
      // The row of the recording stays on the page, so the member can put the recording back.
      async removeRecording(id) {
        await ask(client.story.removeRecording.mutate({ id }));
      },
      async restoreRecording(id) {
        await ask(client.story.restoreRecording.mutate({ id }));
      },
      refresh: async () => {
        await refresh(api.story.get.queryKey());
      },
      setCaption: (photoId, caption) =>
        changeStory(client.album.setCaption.mutate({ photoId, caption })),
      setPeople: (photoId, people) =>
        changeStory(client.album.setPhotoPeople.mutate({ photoId, people })),
      removePhoto: (photoId) => changeStory(client.album.removePhoto.mutate({ photoId })),
      restorePhoto: (photoId) => changeStory(client.album.restorePhoto.mutate({ photoId })),
      comments,
      addRecipe: (id, toRecipeId) =>
        changeRecipe(client.recipe.addToStory.mutate({ recipeId: toRecipeId, storyId: id })),
      removeRecipe: (id, fromRecipeId) =>
        changeRecipe(client.recipe.removeFromStory.mutate({ recipeId: fromRecipeId, storyId: id })),
    },
  });

  /** Does an action on the events, then gets the events again. */
  const changeEvent = async (request: Promise<unknown>) => {
    await ask(request);
    await Promise.all([refresh(api.event.list.queryKey()), refresh(api.event.get.queryKey())]);
  };
  const todayDay = dayOfDate(new Date());
  const eventPage = useEventPage({
    path,
    events: events.data ?? (events.isError ? "problem" : "loading"),
    // The event stays on the page after a member cancels it, so the page can offer to put it back.
    event:
      eventId === null
        ? "loading"
        : (event.data ??
          (event.isError
            ? event.error.data?.code === "NOT_FOUND" || event.error.data?.code === "BAD_REQUEST"
              ? "none"
              : "problem"
            : "loading")),
    tree: tree.data ?? null,
    today: todayDay,
    calendarHref: (id) => `/api/events/${id}/calendar.ics`,
    feed: feed.data ?? (feed.isError ? "problem" : "loading"),
    actions: {
      async makeFeed() {
        queryClient.setQueryData(
          api.event.feed.queryKey(),
          await ask(client.event.makeFeed.mutate()),
        );
      },
      async stopFeed() {
        queryClient.setQueryData(
          api.event.feed.queryKey(),
          await ask(client.event.stopFeed.mutate()),
        );
      },
      async create(fields, tell) {
        const created = await ask(client.event.create.mutate({ ...fields, tell }));
        await refresh(api.event.list.queryKey());
        return created.id;
      },
      update: (id, fields, tell) =>
        changeEvent(client.event.update.mutate({ id, ...fields, tell })),
      async remove(id, tell) {
        await ask(client.event.remove.mutate({ id, tell }));
        await refresh(api.event.list.queryKey());
      },
      restore: (id) => changeEvent(client.event.restore.mutate({ id })),
      answer: (id, going) => changeEvent(client.event.answer.mutate({ id, going })),
    },
  });

  const treePage = useTreePage({
    path,
    tree: tree.data ?? (tree.isError ? "problem" : "loading"),
    viewerPersonId: tree.data?.viewerPersonId ?? null,
    stories: stories.data ?? [],
    recipes: recipes.data ?? [],
    now: new Date(),
    changes: changes.data ?? null,
    files: files.data ?? null,
    photos: personPhotos.data ?? null,
    members: members.data?.filter((one) => one.id !== account.id) ?? null,
    memberName: account.name,
    actions: {
      async setCouple(personId, partnerId, facts) {
        await ask(client.tree.setCouple.mutate({ personId, partnerId, ...facts }));
        await refreshTree();
      },
      async removeCouple(personId, partnerId) {
        const { actionId } = await ask(client.tree.removeCouple.mutate({ personId, partnerId }));
        await refreshTree();
        return actionId;
      },
      async removeParents(childId, parentIds) {
        const { actionId } = await ask(client.tree.removeParents.mutate({ childId, parentIds }));
        await refreshTree();
        return actionId;
      },
      async askStory(personId, question) {
        return (await ask(client.story.ask.mutate({ personId, ...question }))).toName;
      },
      async setPicture(id, picture) {
        await savePicture(id, picture);
        await refreshTree();
      },
      async removePicture(id) {
        await ask(client.tree.removePicture.mutate({ id }));
        await refreshTree();
      },
      async addFile(id, name, file) {
        await saveFile(id, name, file);
        await refreshTree();
      },
      async removeFile(id) {
        await ask(client.tree.removeFile.mutate({ id })).finally(refreshTree);
      },
      async addPerson(fields, relation) {
        const added = await ask(client.tree.addPerson.mutate({ fields, relation }));
        await refreshTree();
        return added.id;
      },
      async updatePerson(id, fields) {
        await ask(client.tree.updatePerson.mutate({ id, fields }));
        await refreshTree();
      },
      async linkPerson(personId, relation) {
        await ask(client.tree.linkPerson.mutate({ personId, relation }));
        await refreshTree();
      },
      async mergePeople(keepId, otherId) {
        await ask(client.tree.mergePeople.mutate({ keepId, otherId }));
        await Promise.all([
          refreshTree(),
          refreshAlbums(),
          refresh(api.story.list.queryKey()),
          refresh(api.story.get.queryKey()),
          refresh(api.recipe.list.queryKey()),
          refresh(api.recipe.get.queryKey()),
          refresh(api.auth.me.queryKey()),
        ]);
      },
      async removePerson(id) {
        await ask(client.tree.removePerson.mutate({ id }));
        await refreshTree();
      },
      async setMe(personId) {
        await ask(client.tree.setMe.mutate({ personId }));
        await refreshTree();
      },
      async addDate(personId, fields) {
        await ask(client.tree.addMilestone.mutate({ personId, fields }));
        await refreshTree();
      },
      async updateDate(id, fields) {
        await ask(client.tree.updateMilestone.mutate({ id, fields }));
        await refreshTree();
      },
      async removeDate(id) {
        await ask(client.tree.removeMilestone.mutate({ id }));
        await refreshTree();
      },
      async undo(actionId) {
        await ask(client.tree.undo.mutate({ actionId })).finally(refreshTree);
      },
    },
  });

  function changeTour(next: TourState, to?: string) {
    setTour(next);
    keepTour(next);
    // The site offers the tour one time. A member who stops it can start it again from the page "You".
    if (next === null && account.needsTour) {
      void client.auth.finishTour
        .mutate()
        .then(() => refresh(api.auth.me.queryKey()))
        .catch(() => undefined);
    }
    if (to !== undefined && to !== path) {
      go(to);
    }
  }
  const me = tree.data?.viewerPersonId ?? null;
  // A new member whose tree has people first says who they are. The site asks one time.
  const askedWho = useRef(wasAskedWho());
  const isNewAtHome =
    path === "/" && tour === "offer" && account.needsTour && !askedWho.current && !tree.isError;
  const mustAskWho =
    isNewAtHome && tree.data !== undefined && me === null && tree.data.people.length > 0;
  // The home page and the offer of the tour wait until the site knows if it must ask.
  const waitsForWho = isNewAtHome && (tree.data === undefined || mustAskWho);
  useEffect(() => {
    if (mustAskWho) {
      askedWho.current = true;
      keepAskedWho();
      go("/you/tree");
    }
  });
  const shownPerson = me ?? tree.data?.people[0]?.id ?? null;
  const steps = tourSteps({
    personPath: shownPerson === null ? null : `/person/${shownPerson}`,
  });

  const frame = (title: string, page: ReactNode) => (
    <Shell
      familyName={family.name}
      crestUrl={family.crestUrl}
      inks={family.inks}
      memberName={account.name}
      title={title}
      guide={
        // The offer of the tour waits while the new member says who they are.
        tour === null || waitsForWho || (tour === "offer" && path === "/you/tree") ? null : (
          <TourGuide state={tour} memberName={account.name} steps={steps} onState={changeTour} />
        )
      }
    >
      {page}
    </Shell>
  );

  if (waitsForWho) {
    return frame("Home", <div aria-busy="true" />);
  }

  if (isHome) {
    const today = new Date();
    const isAlone = members.data?.length === 1;
    // The album with the newest photo, if it has a photo to show.
    const newest = albums.data?.find((one) => one.photos.length > 0);
    // The server gives the stories with the newest first.
    const newestStory = stories.data?.[0];
    // The server gives the recipes by name.
    const newestRecipe = [...(recipes.data ?? [])].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )[0];
    const next =
      tree.data === undefined
        ? null
        : nextBirthday(
            tree.data.people,
            today.getFullYear(),
            today.getMonth() + 1,
            today.getDate(),
          );
    const two = (value: number) => String(value).padStart(2, "0");
    const home = homeEvents({
      events: events.data ?? [],
      today: todayDay,
      birthday:
        next === null
          ? null
          : {
              lead: birthdayLead(next, today),
              date: `${next.year}-${two(next.month)}-${two(next.day)}`,
            },
      onAnswer: (id, going) => void changeEvent(client.event.answer.mutate({ id, going })),
    });
    return frame(
      "Home",
      <HomePage
        memberName={account.name}
        today={today}
        needsWho={tree.data !== undefined && me === null}
        firstSteps={
          isAlone
            ? {
                addCrest: account.role === "admin" && family.crestUrl === null,
                setPassword: !account.hasPassword,
              }
            : null
        }
        lead={home.lead}
        events={home.rows}
        album={
          newest === undefined
            ? null
            : {
                name: newest.name,
                text: albumLine(newest),
                to: `/photos/${newest.id}`,
                pictures: newest.photos.map((photo, index) => ({
                  url: photo.smallUrl,
                  alt: photo.caption ?? `Photo ${index + 1}`,
                })),
              }
        }
        story={
          newestStory === undefined
            ? null
            : {
                name: newestStory.title,
                text: newestStory.excerpt,
                by: `${newestStory.createdByName ?? "A member"} wrote it on ${dayWords(newestStory.createdAt)}.`,
                to: `/stories/${newestStory.id}`,
              }
        }
        recipe={
          newestRecipe === undefined
            ? null
            : {
                name: newestRecipe.title,
                text: newestRecipe.excerpt,
                by: `${newestRecipe.createdByName ?? "A member"} added it on ${dayWords(newestRecipe.createdAt)}.`,
                to: `/recipes/${newestRecipe.id}`,
              }
        }
        birthdays={
          tree.isError
            ? "problem"
            : tree.data === undefined
              ? "loading"
              : birthdaysInMonth(tree.data.people, today.getFullYear(), today.getMonth() + 1)
        }
        memberCount={members.data?.length ?? null}
      />,
    );
  }

  if (treePage !== null) {
    return frame(treePage.title, treePage.page);
  }
  if (albumPage !== null) {
    return frame(albumPage.title, albumPage.page);
  }
  if (storyPage !== null) {
    return frame(storyPage.title, storyPage.page);
  }
  if (recipePage !== null) {
    return frame(recipePage.title, recipePage.page);
  }
  if (eventPage !== null) {
    return frame(eventPage.title, eventPage.page);
  }

  if (path === "/search") {
    return frame(
      "Search",
      <SearchPage
        onFind={(text) => ask(queryClient.fetchQuery(api.search.find.queryOptions({ text })))}
      />,
    );
  }

  if (path === "/you/tree") {
    return frame(
      "You on the tree",
      <WhoPage
        memberName={account.name}
        tree={tree.data ?? (tree.isError ? "problem" : "loading")}
        viewerPersonId={me}
        now={new Date()}
        onSetMe={async (personId) => {
          await ask(client.tree.setMe.mutate({ personId }));
          await refresh(api.tree.get.queryKey());
        }}
      />,
    );
  }

  if (path === "/you") {
    const treePerson = tree.data?.people.find((one) => one.id === me);
    return frame(
      "You",
      <YouPage
        account={account}
        install={install}
        treeName={
          tree.data === undefined
            ? undefined
            : treePerson === undefined
              ? null
              : displayName(treePerson)
        }
        onName={async (name) => {
          await ask(client.auth.setName.mutate({ name }));
          await Promise.all([
            refresh(api.auth.me.queryKey()),
            refresh(api.family.members.queryKey()),
          ]);
        }}
        onPassword={async (password) => {
          await ask(client.auth.setPassword.mutate({ password }));
          await refresh(api.auth.me.queryKey());
        }}
        onEmail={async (email) => {
          await ask(client.auth.requestEmailChange.mutate({ email }));
        }}
        onContact={async (contact) => {
          await ask(client.auth.setContact.mutate(contact));
          await Promise.all([
            refresh(api.auth.me.queryKey()),
            refresh(api.family.members.queryKey()),
          ]);
        }}
        onEventMail={async (on) => {
          await ask(client.auth.setEventMail.mutate({ on }));
          await refresh(api.auth.me.queryKey());
        }}
        onDigestMail={async (on) => {
          await ask(client.auth.setDigestMail.mutate({ on }));
          await refresh(api.auth.me.queryKey());
        }}
        onTour={() => changeTour(0, "/")}
        onSignOut={async () => {
          keepTour(null);
          await ask(client.auth.logOut.mutate());
          history.replaceState(null, "", "/");
          await refresh(api.auth.me.queryKey());
        }}
      />,
    );
  }

  if (path === "/members") {
    return frame(
      "Family members",
      <MembersPage
        myId={account.id}
        canManage={account.role === "admin"}
        members={members.data ?? null}
        invites={invites.data ?? null}
        onInvite={async (email) => {
          await ask(client.invite.create.mutate({ email }));
          await refresh(api.invite.listOpen.queryKey());
        }}
        onCancel={async (id) => {
          await ask(client.invite.cancel.mutate({ id })).finally(() =>
            refresh(api.invite.listOpen.queryKey()),
          );
        }}
      />,
    );
  }

  const memberId = /^\/members\/([^/]+)$/.exec(path)?.[1];
  if (memberId !== undefined) {
    if (account.role !== "admin") {
      return frame("Family members", <NoPage />);
    }
    if (members.data === undefined) {
      return frame("Family members", <p>{members.isError ? "Load the page again." : "\u00a0"}</p>);
    }
    const member = members.data.find((one) => one.id === memberId) ?? null;
    const refreshMembers = () =>
      Promise.all([refresh(api.family.members.queryKey()), refresh(api.auth.me.queryKey())]);
    return frame(
      member?.name ?? "Family members",
      <MemberPage
        key={memberId}
        member={member}
        isMe={memberId === account.id}
        onEmail={async (email) => {
          await ask(client.family.setEmail.mutate({ accountId: memberId, email }));
          await refreshMembers();
        }}
        onRole={async (role) => {
          await ask(client.family.setRole.mutate({ accountId: memberId, role }));
          await refreshMembers();
        }}
        onRemove={async () => {
          await ask(client.family.removeMember.mutate({ accountId: memberId }));
          go("/members");
          await refreshMembers();
        }}
      />,
    );
  }

  if (path === "/settings/removed") {
    if (account.role !== "admin") {
      return frame("This page does not exist", <NoPage />);
    }
    const act = (what: "putBack" | "deleteForEver") => async (item: RemovedItem) => {
      await ask(client.bin[what].mutate({ kind: item.kind, id: item.id })).finally(() =>
        refresh(api.bin.list.queryKey()),
      );
      await Promise.all([
        refreshAlbums(),
        refresh(api.story.list.queryKey()),
        refresh(api.story.get.queryKey()),
        refresh(api.recipe.list.queryKey()),
        refresh(api.recipe.get.queryKey()),
        refresh(api.event.list.queryKey()),
        refresh(api.event.get.queryKey()),
      ]);
    };
    return frame(
      "Removed things",
      <RemovedPage
        items={removed.data === undefined ? null : removedItems(removed.data)}
        onPutBack={act("putBack")}
        onDelete={act("deleteForEver")}
      />,
    );
  }

  if (path === "/settings") {
    return frame(
      "Site settings",
      <SettingsPage
        isAdmin={account.role === "admin"}
        familyName={family.name}
        crestUrl={family.crestUrl}
        onName={async (name) => {
          await ask(client.family.setName.mutate({ name }));
          await refresh(api.family.public.queryKey());
        }}
        onCrest={async (picture) => {
          await saveCrest(picture);
          await refresh(api.family.public.queryKey());
        }}
        onGedcom={async (file, check) => {
          const facts = await sendGedcom(file, check);
          if (!check) {
            await refreshTree();
          }
          return facts;
        }}
      />,
    );
  }

  return frame("This page does not exist", <NoPage />);
}
