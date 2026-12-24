import { type AccountRole, INVITE_DAYS } from "@app/shared";
import { type FormEvent, useState } from "react";
import { PageLink } from "../../lib/route.tsx";
import {
  Button,
  ButtonLink,
  Field,
  Initials,
  PageTitle,
  Section,
  uiStyles as ui,
  useAction,
} from "../../ui/ui.tsx";
import { memberInitials } from "../shell/Shell.tsx";
import styles from "./Members.module.css";

/**
 * A member of the site, with the contact details that the member gives to the family.
 * The email address is there when the member shows it, and always for an admin.
 * Only an admin gets the day when the member joined.
 */
export type Member = {
  id: string;
  name: string;
  role: AccountRole;
  /** Empty when the member gave no phone number. */
  phone: string;
  /** The address in a few lines. Empty when the member gave no address. */
  address: string;
  email?: string;
  joinedAt?: string | Date;
};

/** A phone number as a `tel:` address: the figures and the plus sign. */
const phoneHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;

export type OpenInvite = {
  id: string;
  email: string;
  invitedByName: string;
  expiresAt: string | Date;
  /** A member can cancel their own invites. An admin can cancel all invites. */
  canCancel: boolean;
};

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" });

function InviteRow({
  invite,
  onCancel,
}: {
  invite: OpenInvite;
  onCancel(id: string): Promise<void>;
}) {
  const action = useAction();
  return (
    <li>
      <span className={ui.rowText}>
        <b>{invite.email}</b>
        <span>
          Invited by {invite.invitedByName}. The link works until{" "}
          {day.format(new Date(invite.expiresAt))}.
        </span>
        {action.message}
      </span>
      {invite.canCancel && (
        <Button
          plain
          busy={action.busy}
          aria-label={`Cancel the invite to ${invite.email}`}
          onClick={() =>
            void action.run(async () => {
              await onCancel(invite.id);
              return undefined;
            })
          }
        >
          Cancel
        </Button>
      )}
    </li>
  );
}

/** Who is on the site, who has an invite, and the form that invites a relative. */
export function MembersPage({
  myId,
  canManage,
  members,
  invites,
  onInvite,
  onCancel,
}: {
  myId: string;
  /** True for an admin, who can change the account of each member. */
  canManage: boolean;
  /** Null while the server has not answered. */
  members: readonly Member[] | null;
  invites: readonly OpenInvite[] | null;
  onInvite(email: string): Promise<void>;
  onCancel(id: string): Promise<void>;
}) {
  const [email, setEmail] = useState("");
  const invite = useAction();
  const mine = members?.find((member) => member.id === myId);

  function send(event: FormEvent) {
    event.preventDefault();
    void invite.run(async () => {
      const address = email.trim();
      if (!/^\S+@\S+\.\S+$/.test(address)) {
        throw new Error("Type the email address of your relative.");
      }
      await onInvite(address);
      setEmail("");
      return `An invite is on its way to ${address}. It works for ${INVITE_DAYS} days.`;
    });
  }

  return (
    <div className={ui.narrow}>
      <PageTitle>Family members</PageTitle>
      {members !== null && (
        <p className={ui.lead}>
          {members.length === 1
            ? "You are the only one here. Ask a relative to join."
            : `${members.length} are here. Ask a relative to join.`}
        </p>
      )}
      {mine !== undefined && mine.phone === "" && mine.address === "" && (
        <p className={ui.pageText}>
          The list shows the phone number and the address of each member who gives them.{" "}
          <PageLink to="/you">Add your contact details</PageLink>
        </p>
      )}

      <Section title="Invite a relative">
        <form className={ui.stack} onSubmit={send} noValidate>
          <Field
            label="Their email address"
            hint="They get an email with a link. The link lets them in."
            name="email"
            type="email"
            inputMode="email"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            problemId={invite.problemId}
          />
          {invite.message}
          <Button type="submit" wide busy={invite.busy}>
            {invite.busy ? "Sending…" : "Send the invite"}
          </Button>
        </form>
      </Section>

      {invites !== null && invites.length > 0 && (
        <Section title="Waiting for an answer">
          <ul className={ui.rows}>
            {invites.map((open) => (
              <InviteRow key={open.id} invite={open} onCancel={onCancel} />
            ))}
          </ul>
        </Section>
      )}

      <Section title="Members">
        {members === null ? (
          <p className={ui.text}>{"\u00a0"}</p>
        ) : (
          <ul className={ui.rows}>
            {members.map((member) => (
              <li key={member.id}>
                <Initials>{memberInitials(member.name)}</Initials>
                <span className={ui.rowText}>
                  <b>
                    {member.name}
                    {member.id === myId && " (you)"}
                  </b>
                  {member.role === "admin" && <span>Looks after the site</span>}
                  {member.phone !== "" && (
                    <span>
                      <a className={styles.contact} href={phoneHref(member.phone)}>
                        {member.phone}
                      </a>
                    </span>
                  )}
                  {member.email !== undefined && (
                    <span>
                      <a className={styles.contact} href={`mailto:${member.email}`}>
                        {member.email}
                      </a>
                    </span>
                  )}
                  {member.address !== "" && (
                    <span className={styles.address}>{member.address}</span>
                  )}
                </span>
                {canManage && (
                  <ButtonLink
                    to={`/members/${member.id}`}
                    plain
                    aria-label={`Change the account of ${member.name}`}
                  >
                    Change
                  </ButtonLink>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
