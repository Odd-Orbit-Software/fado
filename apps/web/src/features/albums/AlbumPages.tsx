import type { TreeData } from "@app/shared";
import type { ReactNode } from "react";
import { useGo } from "../../lib/route.tsx";
import { ButtonLink, PageTitle, uiStyles as ui } from "../../ui/ui.tsx";
import type { CommentActions, CommentHome } from "../comments/Comments.tsx";
import { AlbumForm } from "./AlbumForm.tsx";
import { AlbumPage } from "./AlbumPage.tsx";
import { AlbumsPage } from "./AlbumsPage.tsx";
import { PhotoPage } from "./PhotoPage.tsx";
import { SharePage } from "./SharePage.tsx";
import type { AlbumFields, AlbumSummary, AlbumView } from "./words.ts";

const ALBUM = /^\/photos\/([^/]+)(?:\/(edit|share|photo\/([^/]+)))?$/;

/** True for the address of a page of the albums. */
export const isAlbumPath = (path: string) => path === "/photos" || ALBUM.test(path);

/** The id of the album whose page is open. Null for the list of albums and for other pages. */
export function openAlbumId(path: string) {
  const id = ALBUM.exec(path)?.[1];
  return id === undefined || id === "new" ? null : id;
}

/** What the pages of the albums ask the site to do. */
export type AlbumActions = {
  /** Gives the id of the new album. */
  create(fields: AlbumFields): Promise<string>;
  update(albumId: string, fields: AlbumFields): Promise<void>;
  remove(albumId: string): Promise<void>;
  restore(albumId: string): Promise<void>;
  /** Sends one photo. `refresh` then gets the album again. */
  addPhoto(albumId: string, photo: File): Promise<void>;
  refresh(): Promise<void>;
  setCaption(photoId: string, caption: string): Promise<void>;
  setPeople(photoId: string, people: string[]): Promise<void>;
  setCover(albumId: string, photoId: string): Promise<void>;
  removePhoto(photoId: string): Promise<void>;
  restorePhoto(photoId: string): Promise<void>;
  share(albumId: string): Promise<void>;
  newPassword(albumId: string): Promise<void>;
  stopSharing(albumId: string): Promise<void>;
  /** The comments of a photo. */
  comments(on: CommentHome): CommentActions;
};

/** The page that shows while the site does not have the answer, or when the album does not exist. */
function Wait({ title, text, back }: { title: string; text: string; back?: boolean }) {
  return (
    <div className={ui.narrow}>
      <PageTitle>{title}</PageTitle>
      <p className={ui.pageText}>{text}</p>
      {back === true && (
        <p className={ui.pageText}>
          <ButtonLink to="/photos" plain>
            Go to the albums
          </ButtonLink>
        </p>
      )}
    </div>
  );
}

type Loaded<T> = T | "loading" | "problem";

/**
 * Finds the page of the albums for an address: the list, one album, one photo, or a form.
 * `album` is the album of the address. It is "none" when the site has no such album.
 */
export function useAlbumPage({
  path,
  albums,
  album,
  tree,
  viewerPersonId,
  now,
  actions,
}: {
  path: string;
  albums: Loaded<readonly AlbumSummary[]>;
  album: Loaded<AlbumView | "none">;
  /** The tree, for the people in a photo. The page of a photo shows without it. */
  tree: Loaded<TreeData>;
  viewerPersonId: string | null;
  now: Date;
  actions: AlbumActions;
}): { title: string; page: ReactNode } | null {
  const go = useGo();
  if (!isAlbumPath(path)) {
    return null;
  }
  const waiting = (state: "loading" | "problem") => ({
    title: "Photos",
    page: (
      <Wait
        title="Photos"
        text={
          state === "loading" ? "One moment." : "We could not get the photos. Load the page again."
        }
      />
    ),
  });

  if (path === "/photos") {
    return typeof albums === "string"
      ? waiting(albums)
      : { title: "Photos", page: <AlbumsPage albums={albums} /> };
  }
  if (path === "/photos/new") {
    return {
      title: "Make an album",
      page: (
        <AlbumForm
          key={path}
          album={null}
          backTo="/photos"
          onSave={async (fields) => go(`/photos/${await actions.create(fields)}`)}
        />
      ),
    };
  }
  if (album === "loading" || album === "problem") {
    return waiting(album);
  }
  const [, id = "", part, photoId] = ALBUM.exec(path) ?? [];
  const home = `/photos/${id}`;
  if (album === "none") {
    // After a member removes an album, the form stays open and offers to put the album back.
    return {
      title: "This album does not exist",
      page: <Wait title="This album does not exist" text="A member possibly removed it." back />,
    };
  }
  if (part === "edit") {
    return {
      title: "Change the album",
      page: (
        <AlbumForm
          key={path}
          album={album}
          backTo={home}
          onSave={async (fields) => {
            await actions.update(id, fields);
            go(home);
          }}
          onRemove={() => actions.remove(id)}
          onRestore={async () => {
            await actions.restore(id);
            go(home);
          }}
        />
      ),
    };
  }
  if (part === "share") {
    return {
      title: "Share with guests",
      page: (
        <SharePage
          album={album}
          onShare={() => actions.share(id)}
          onNewPassword={() => actions.newPassword(id)}
          onStop={() => actions.stopSharing(id)}
        />
      ),
    };
  }
  if (photoId !== undefined) {
    return {
      title: album.name,
      page: (
        <PhotoPage
          key={photoId}
          album={album}
          photoId={photoId}
          {...(typeof tree === "string"
            ? {}
            : {
                who: {
                  tree,
                  viewerPersonId,
                  now,
                  onPeople: (people) => actions.setPeople(photoId, people),
                },
              })}
          comments={(one) => actions.comments({ photoId: one })}
          onCaption={(caption) => actions.setCaption(photoId, caption)}
          onCover={() => actions.setCover(id, photoId)}
          onRemove={() => actions.removePhoto(photoId)}
          onRestore={() => actions.restorePhoto(photoId)}
        />
      ),
    };
  }
  return {
    title: album.name,
    page: (
      <AlbumPage
        key={id}
        album={album}
        onAddPhoto={(photo) => actions.addPhoto(id, photo)}
        onAdded={actions.refresh}
      />
    ),
  };
}
