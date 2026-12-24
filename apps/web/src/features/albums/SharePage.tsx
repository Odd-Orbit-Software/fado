import { Button, ButtonLink, PageTitle, Section, uiStyles as ui, useAction } from "../../ui/ui.tsx";
import styles from "./Albums.module.css";
import type { AlbumView } from "./words.ts";

/** Puts text on the clipboard of the device. */
async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    throw new Error("The browser did not copy it. Select the text and copy it yourself.");
  }
}

/** The page that shares one album with guests: people who have no account. */
export function SharePage({
  album,
  onShare,
  onNewPassword,
  onStop,
}: {
  album: AlbumView;
  onShare(): Promise<void>;
  onNewPassword(): Promise<void>;
  onStop(): Promise<void>;
}) {
  const action = useAction();
  const home = `/photos/${album.id}`;
  const { share } = album;

  return (
    <div className={ui.narrow}>
      <PageTitle>Share with guests</PageTitle>
      {share === null ? (
        <>
          <p className={ui.pageText}>
            A guest is a person with no account on this site, for example a friend of the family. A
            guest gets a link and a password, and sees only the album “{album.name}”.
          </p>
          <div className={`${ui.stack} ${styles.albumActions}`}>
            {action.message}
            <div className={ui.actions}>
              <Button
                busy={action.busy}
                onClick={() =>
                  void action.run(async () => {
                    await onShare();
                    return "The album is shared.";
                  })
                }
              >
                Share this album
              </Button>
              <ButtonLink to={home} plain>
                Go back, change nothing
              </ButtonLink>
            </div>
          </div>
        </>
      ) : (
        <>
          <p className={ui.pageText}>
            The album “{album.name}” is shared. Send the link and the password to your guest. The
            guest sees only this album. Each member can read the link and the password on this page.
          </p>

          <dl className={styles.share}>
            <dt>Link</dt>
            <dd>
              <span className={styles.link}>{share.link}</span>
              <Button
                quiet
                onClick={() =>
                  void action.run(async () => {
                    await copy(share.link);
                    return "The link is copied.";
                  })
                }
              >
                Copy the link
              </Button>
            </dd>
            <dt>Password</dt>
            <dd>
              <span className={styles.password}>{share.password}</span>
              <Button
                quiet
                onClick={() =>
                  void action.run(async () => {
                    await copy(share.password);
                    return "The password is copied.";
                  })
                }
              >
                Copy the password
              </Button>
            </dd>
          </dl>
          {action.message}
          <p className={styles.albumActions}>
            <ButtonLink to={home} plain>
              Go back to the album
            </ButtonLink>
          </p>

          <Section title="Change the sharing">
            <div className={ui.stack}>
              <p className={ui.text}>
                With a new password, each guest must type the new password. The link stays the same.
              </p>
              <Button
                quiet
                onClick={() =>
                  void action.run(async () => {
                    await onNewPassword();
                    return "The album has a new password.";
                  })
                }
              >
                Make a new password
              </Button>
              <p className={ui.text}>
                When you stop the sharing, the link stops immediately and never works again.
              </p>
              <Button
                quiet
                onClick={() =>
                  void action.run(async () => {
                    await onStop();
                    return "The album is not shared now.";
                  })
                }
              >
                Stop the sharing
              </Button>
            </div>
          </Section>
        </>
      )}
    </div>
  );
}
