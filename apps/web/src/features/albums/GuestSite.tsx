import { familyInitials, type Inks } from "@app/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type CSSProperties, type FormEvent, type ReactNode, useEffect, useState } from "react";
import { api, client } from "../../api.ts";
import { toProblem } from "../../lib/problem.ts";
import { BrowserRoutes, usePath } from "../../lib/route.tsx";
import { Button, Field, PageTitle, uiStyles as ui, useAction } from "../../ui/ui.tsx";
import styles from "./Albums.module.css";
import { OnePhoto, PhotoGrid } from "./Photos.tsx";
import { albumLine, type PhotoView } from "./words.ts";

/** The frame of a page for a guest: the crest and the name of the family, and no menu. */
export function GuestFrame({
  familyName,
  crestUrl,
  inks,
  title,
  children,
}: {
  familyName: string;
  crestUrl: string | null;
  inks: Inks;
  /** The name of the open page. The tab of the browser shows it. */
  title: string;
  children: ReactNode;
}) {
  useEffect(() => {
    document.title = `${title} · ${familyName}`;
  }, [title, familyName]);
  return (
    <div
      className={styles.guest}
      style={{ "--deep": inks.deep, "--bright": inks.bright } as CSSProperties}
    >
      <header className={styles.guestHead}>
        {crestUrl !== null ? (
          <img src={crestUrl} alt="" />
        ) : (
          <span className={ui.monogram} aria-hidden="true">
            {familyInitials(familyName)}
          </span>
        )}
        {familyName}
      </header>
      <main className={styles.guestPage}>{children}</main>
    </div>
  );
}

/** The form where a guest types the password of a shared album. */
export function GuestDoor({
  familyName,
  onOpen,
}: {
  familyName: string;
  onOpen(password: string): Promise<void>;
}) {
  const [password, setPassword] = useState("");
  const open = useAction();

  function submit(event: FormEvent) {
    event.preventDefault();
    void open.run(async () => {
      if (password.trim() === "") {
        throw new Error("Type the password.");
      }
      await onOpen(password);
      return undefined;
    });
  }

  return (
    <div className={ui.narrow}>
      <PageTitle>Photos from {familyName.replace(/^The /, "the ")}</PageTitle>
      <p className={ui.pageText}>
        A member of the family shared an album with you. Type the password that came with the link.
      </p>
      <form className={ui.stack} onSubmit={submit} noValidate style={{ marginTop: "1.75rem" }}>
        <Field
          label="Password"
          hint="Three words, for example “lantern-otter-plum”."
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          aria-describedby={open.problemId}
        />
        {open.message}
        <Button type="submit" busy={open.busy}>
          Open the album
        </Button>
      </form>
    </div>
  );
}

/** A shared album for a guest: the photos, and one photo at a time. The guest can change nothing. */
export function GuestAlbum({
  token,
  path,
  album,
}: {
  token: string;
  /** The address of the open page. */
  path: string;
  album: { name: string; date: string | null; photos: PhotoView[] };
}) {
  const home = `/shared/${token}`;
  const photoId = path.startsWith(`${home}/photo/`) ? path.slice(home.length + 7) : null;
  if (photoId !== null) {
    return (
      <OnePhoto
        photos={album.photos}
        photoId={photoId}
        albumName={album.name}
        toAlbum={home}
        toPhoto={(id) => `${home}/photo/${id}`}
      />
    );
  }
  return (
    <div className={styles.page}>
      <h1 className={ui.title}>{album.name}</h1>
      <p className={ui.pageText}>
        {albumLine({ date: album.date, photoCount: album.photos.length })}
      </p>
      <PhotoGrid photos={album.photos} toPhoto={(id) => `${home}/photo/${id}`} />
    </div>
  );
}

/** One message for a guest, for example for a link that does not work. */
export function GuestMessage({ title, text }: { title: string; text: string }) {
  return (
    <div className={ui.narrow}>
      <PageTitle>{title}</PageTitle>
      <p className={ui.pageText}>{text}</p>
    </div>
  );
}

/** The token of the link of a guest, from an address such as "/shared/TOKEN/photo/ID". */
export const sharedTokenOf = (path: string) => /^\/shared\/([^/]+)/.exec(path)?.[1] ?? null;

/** The site for a guest who has the link of a shared album, connected to the server. */
export function GuestSite({ token }: { token: string }) {
  return (
    <BrowserRoutes>
      <Pages token={token} />
    </BrowserRoutes>
  );
}

function Pages({ token }: { token: string }) {
  const path = usePath();
  const queryClient = useQueryClient();
  const family = useQuery(api.family.public.queryOptions());
  const shared = useQuery({ ...api.shared.get.queryOptions({ token }), retry: false });

  const familyName = shared.data?.familyName ?? family.data?.name ?? "The family";
  const frame = (title: string, page: ReactNode) => (
    <GuestFrame
      familyName={familyName}
      crestUrl={family.data?.crestUrl ?? null}
      inks={family.data?.inks ?? { deep: "#1d5c3a", bright: "#f1c232" }}
      title={title}
    >
      {page}
    </GuestFrame>
  );

  if (shared.isError) {
    return frame(
      "This link does not work",
      <GuestMessage title="This link does not work" text={toProblem(shared.error).message} />,
    );
  }
  if (shared.data === undefined || family.isPending) {
    return frame("Photos", <p className={ui.note}>One moment.</p>);
  }
  if (shared.data.album === null) {
    return frame(
      "Photos",
      <GuestDoor
        familyName={familyName}
        onOpen={async (password) => {
          await client.shared.open.mutate({ token, password }).catch((error: unknown) => {
            throw toProblem(error);
          });
          await queryClient.invalidateQueries({ queryKey: api.shared.get.queryKey() });
        }}
      />,
    );
  }
  return frame(
    shared.data.album.name,
    <GuestAlbum token={token} path={path} album={shared.data.album} />,
  );
}
