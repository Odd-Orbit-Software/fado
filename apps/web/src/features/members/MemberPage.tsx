import { type FormEvent, useState } from "react";
import {
  Button,
  ButtonLink,
  Field,
  PageTitle,
  Section,
  uiStyles as ui,
  useAction,
} from "../../ui/ui.tsx";
import type { Member } from "./MembersPage.tsx";

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });

/**
 * What an admin can do for one member: change the email address, make the member an admin,
 * and remove the account. Only an admin gets this page.
 */
export function MemberPage({
  member,
  isMe,
  onEmail,
  onRole,
  onRemove,
}: {
  /** Null when the site has no such member. */
  member: Member | null;
  isMe: boolean;
  onEmail(email: string): Promise<void>;
  onRole(role: Member["role"]): Promise<void>;
  /** Removes the account. The page of the members then opens. */
  onRemove(): Promise<void>;
}) {
  const [email, setEmail] = useState(member?.email ?? "");
  const [isSure, setIsSure] = useState(false);
  const emailAction = useAction();
  const roleAction = useAction();
  const removeAction = useAction();

  if (member === null) {
    return (
      <div className={ui.narrow}>
        <PageTitle>This member is not on the site</PageTitle>
        <p className={ui.pageText}>An admin possibly removed the account.</p>
        <p className={ui.pageText}>
          <ButtonLink to="/members" plain>
            Go to the family members
          </ButtonLink>
        </p>
      </div>
    );
  }
  const first = member.name.trim().split(/\s+/)[0] ?? member.name;
  const isAdmin = member.role === "admin";

  function saveEmail(event: FormEvent) {
    event.preventDefault();
    void emailAction.run(async () => {
      const address = email.trim();
      if (!/^\S+@\S+\.\S+$/.test(address)) {
        throw new Error("Type an email address.");
      }
      await onEmail(address);
      return `${first} now signs in with ${address.toLowerCase()}.`;
    });
  }

  return (
    <div className={ui.narrow}>
      <PageTitle>{member.name}</PageTitle>
      <p className={ui.lead}>
        {isMe ? "This is your account." : `${first} is a member of the site`}
        {!isMe && member.joinedAt !== undefined && ` from ${day.format(new Date(member.joinedAt))}`}
        {!isMe && "."}
      </p>

      <Section title="Email address">
        <form className={ui.stack} onSubmit={saveEmail} noValidate>
          <p className={ui.text}>
            Change the address for a member who cannot use the old address. The site sends no link
            to the new address, so make sure that it is correct.
          </p>
          <Field
            label={`The address that ${isMe ? "you sign" : `${first} signs`} in with`}
            name="member-email"
            type="email"
            inputMode="email"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            problemId={emailAction.problemId}
          />
          {emailAction.message}
          <Button type="submit" quiet busy={emailAction.busy}>
            Save the address
          </Button>
        </form>
      </Section>

      <Section title="Admin">
        <div className={ui.stack}>
          <p className={ui.text}>
            {isAdmin
              ? `${isMe ? "You are" : `${first} is`} an admin. An admin can change the site settings, help a member who cannot sign in, and remove a member.`
              : `An admin can change the site settings, help a member who cannot sign in, and remove a member. ${first} cannot do these things now.`}
          </p>
          {roleAction.message}
          <Button
            quiet
            busy={roleAction.busy}
            onClick={() =>
              void roleAction.run(async () => {
                await onRole(isAdmin ? "member" : "admin");
                return isAdmin
                  ? `${isMe ? "You are" : `${first} is`} not an admin now.`
                  : `${first} is an admin now.`;
              })
            }
          >
            {isAdmin
              ? isMe
                ? "Stop being an admin"
                : `Make ${first} a member with no admin tasks`
              : `Make ${first} an admin`}
          </Button>
        </div>
      </Section>

      <Section title="Remove from the site">
        <div className={ui.stack}>
          {isMe ? (
            <p className={ui.text}>
              You cannot remove your own account. Ask a different admin to do it.
            </p>
          ) : (
            <>
              <p className={ui.text}>
                After this, {first} cannot sign in. The photos, the stories and the changes of{" "}
                {first} stay on the site, but with no name. You can invite {first} again later.
              </p>
              {removeAction.message}
              {isSure ? (
                <div className={ui.actions}>
                  <Button
                    busy={removeAction.busy}
                    onClick={() =>
                      void removeAction.run(async () => {
                        await onRemove();
                        return undefined;
                      })
                    }
                  >
                    Yes, remove {first}
                  </Button>
                  <Button plain onClick={() => setIsSure(false)}>
                    Keep {first}
                  </Button>
                </div>
              ) : (
                <Button quiet onClick={() => setIsSure(true)}>
                  Remove {first} from the site
                </Button>
              )}
            </>
          )}
        </div>
      </Section>

      <p className={ui.pageText}>
        <ButtonLink to="/members" plain>
          All family members
        </ButtonLink>
      </p>
    </div>
  );
}
