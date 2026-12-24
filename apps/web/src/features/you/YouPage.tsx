import type { Account, Contact } from "@app/shared";
import { type FormEvent, useState } from "react";
import type { Install } from "../../lib/install.ts";
import {
  Button,
  Check,
  Field,
  GoRow,
  PageTitle,
  Section,
  TextArea,
  uiStyles as ui,
  useAction,
} from "../../ui/ui.tsx";

/** The page of the member: the name, the password, the way to the other pages, and the way out. */
export function YouPage({
  account,
  onName,
  onPassword,
  onEmail,
  onContact,
  onEventMail,
  onDigestMail,
  onTour,
  install,
  treeName,
  onSignOut,
}: {
  account: Account;
  /** The name of the member on the tree. Null when the site does not know who the member is. */
  treeName?: string | null | undefined;
  onName(name: string): Promise<void>;
  onPassword(password: string): Promise<void>;
  /** Sends a link to a new email address. The address changes when the member uses the link. */
  onEmail(email: string): Promise<void>;
  /** Keeps the contact details that the member gives to the family. */
  onContact(contact: Contact): Promise<void>;
  /** Starts or stops the emails about family events. */
  onEventMail(on: boolean): Promise<void>;
  /** Starts or stops the weekly email about what is new. */
  onDigestMail(on: boolean): Promise<void>;
  /** Starts the tour of the site from its first step. */
  onTour(): void;
  /** What the site knows about its place on the home screen of the device. */
  install: Install;
  onSignOut(): Promise<void>;
}) {
  const [name, setName] = useState(account.name);
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const emailAction = useAction();
  const nameAction = useAction();
  const passwordAction = useAction();
  const mailAction = useAction();
  const [eventMail, setEventMail] = useState(account.eventMail);
  const digestAction = useAction();
  const [digestMail, setDigestMail] = useState(account.digestMail);
  const signOutAction = useAction();
  const contactAction = useAction();
  const [phone, setPhone] = useState(account.phone);
  const [address, setAddress] = useState(account.address);
  const [showEmail, setShowEmail] = useState(account.showEmail);

  function saveContact(event: FormEvent) {
    event.preventDefault();
    void contactAction.run(async () => {
      if (!/^[\d\s()+./-]*$/.test(phone)) {
        throw new Error("Type the phone number with figures, for example 087 123 4567.");
      }
      await onContact({ phone, address, showEmail });
      return "Your contact details are saved.";
    });
  }
  const installAction = useAction();

  function saveName(event: FormEvent) {
    event.preventDefault();
    void nameAction.run(async () => {
      if (name.trim() === "") {
        throw new Error("Type your name.");
      }
      await onName(name);
      return "Your name is saved.";
    });
  }

  function sendEmailLink(event: FormEvent) {
    event.preventDefault();
    void emailAction.run(async () => {
      const address = email.trim();
      if (!/^\S+@\S+\.\S+$/.test(address)) {
        throw new Error("Type your new email address.");
      }
      await onEmail(address);
      setEmail("");
      return `A link is on its way to ${address}. Open it to confirm the address. Until then you sign in as ${account.email}.`;
    });
  }

  function savePassword(event: FormEvent) {
    event.preventDefault();
    void passwordAction.run(async () => {
      if (password.length < 10) {
        throw new Error("Use 10 characters or more.");
      }
      await onPassword(password);
      setPassword("");
      return "Your password is saved.";
    });
  }

  return (
    <div className={ui.narrow}>
      <PageTitle>You</PageTitle>
      <p className={ui.lead}>
        You sign in as <b>{account.email}</b>.
      </p>

      <Section title="Your name">
        <form className={ui.stack} onSubmit={saveName} noValidate>
          <Field
            label="The name that the family sees"
            name="name"
            autoComplete="name"
            maxLength={100}
            value={name}
            onChange={(event) => setName(event.target.value)}
            problemId={nameAction.problemId}
          />
          {nameAction.message}
          <Button type="submit" busy={nameAction.busy}>
            {nameAction.busy ? "Saving…" : "Save the name"}
          </Button>
        </form>
      </Section>

      <Section title="Email address">
        <form className={ui.stack} onSubmit={sendEmailLink} noValidate>
          <Field
            label="A new email address"
            hint="The site sends a link to the new address. The address changes when you open the link."
            name="new-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            problemId={emailAction.problemId}
          />
          {emailAction.message}
          <Button type="submit" quiet busy={emailAction.busy}>
            {emailAction.busy ? "Sending…" : "Send the link"}
          </Button>
        </form>
      </Section>

      <Section title="Contact details">
        <form className={ui.stack} onSubmit={saveContact} noValidate>
          <p className={ui.text}>
            The members of the family see these details in the list of members. Nobody else sees
            them. Each field can stay empty.
          </p>
          <Field
            label="Phone number"
            name="tel"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            maxLength={40}
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
          />
          <TextArea
            label="Address"
            name="address"
            autoComplete="street-address"
            rows={3}
            maxLength={400}
            value={address}
            onChange={(event) => setAddress(event.target.value)}
          />
          <Check
            label="Show my email address to the family"
            checked={showEmail}
            onChange={(event) => setShowEmail(event.target.checked)}
          />
          {contactAction.message}
          <Button type="submit" quiet busy={contactAction.busy}>
            {contactAction.busy ? "Saving…" : "Save the contact details"}
          </Button>
        </form>
      </Section>

      <Section title="Password">
        <form className={ui.stack} onSubmit={savePassword} noValidate>
          <p className={ui.text}>
            {account.hasPassword
              ? "You have a password. A link by email also works."
              : "You do not need a password. A link by email always works."}
          </p>
          <Field
            label={account.hasPassword ? "A new password" : "A password, if you want one"}
            hint="10 characters or more."
            name="new-password"
            type="password"
            autoComplete="new-password"
            maxLength={200}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            problemId={passwordAction.problemId}
          />
          {passwordAction.message}
          <Button type="submit" quiet busy={passwordAction.busy}>
            {passwordAction.busy
              ? "Saving…"
              : account.hasPassword
                ? "Change the password"
                : "Set the password"}
          </Button>
        </form>
      </Section>

      <Section title="Emails">
        <div className={ui.stack}>
          <p className={ui.text}>
            The site can send you an email about a new event, a change and a reminder two days
            before.
          </p>
          <Check
            label="Send me the emails about family events"
            checked={eventMail}
            disabled={mailAction.busy}
            onChange={(event) => {
              const on = event.target.checked;
              setEventMail(on);
              void mailAction.run(async () => {
                try {
                  await onEventMail(on);
                } catch (error) {
                  setEventMail(!on);
                  throw error;
                }
                return on ? "You get the emails about events." : "You get no emails about events.";
              });
            }}
          />
          {mailAction.message}
          <p className={ui.text}>
            On each Sunday, the site can also send you one email with the new photos, stories and
            people of the week. It sends no email in a week with nothing new.
          </p>
          <Check
            label="Send me the weekly email about what is new"
            checked={digestMail}
            disabled={digestAction.busy}
            onChange={(event) => {
              const on = event.target.checked;
              setDigestMail(on);
              void digestAction.run(async () => {
                try {
                  await onDigestMail(on);
                } catch (error) {
                  setDigestMail(!on);
                  throw error;
                }
                return on ? "You get the weekly email." : "You get no weekly email.";
              });
            }}
          />
          {digestAction.message}
        </div>
      </Section>

      <Section title="The site">
        <ul className={ui.rows}>
          {treeName !== undefined && (
            <li>
              <GoRow
                to="/you/tree"
                label="You on the tree"
                text={
                  treeName === null
                    ? "The tree does not know who you are."
                    : `You are ${treeName} on the tree.`
                }
              />
            </li>
          )}
          <li>
            <GoRow
              to="/members"
              label="Family members"
              text="See who is here and invite a relative."
            />
          </li>
          {account.role === "admin" && (
            <li>
              <GoRow to="/settings" label="Site settings" text="The family name and the crest." />
            </li>
          )}
        </ul>
      </Section>

      {!install.isInstalled && (
        <Section title="The site on your phone">
          <div className={ui.stack}>
            <p className={ui.text}>
              Put the site on the home screen of your phone. It then opens as an app. Its icon is
              the crest of the family, or the rings when the family has no crest.
            </p>
            {install.canAsk ? (
              <>
                {installAction.message}
                <div>
                  <Button
                    quiet
                    busy={installAction.busy}
                    onClick={() =>
                      void installAction.run(async () =>
                        (await install.ask()) ? "The site is on this device." : undefined,
                      )
                    }
                  >
                    Put the site on this device
                  </Button>
                </div>
              </>
            ) : (
              <ul className={ui.stack}>
                <li className={ui.text}>
                  <b>On an iPhone or an iPad:</b> open the site in Safari and push the Share button.
                  Then choose “Add to Home Screen”.
                </li>
                <li className={ui.text}>
                  <b>On an Android phone:</b> open the site in Chrome and open the menu with the
                  three dots. Then choose “Add to Home screen”.
                </li>
              </ul>
            )}
          </div>
        </Section>
      )}

      <Section title="Tour of the site">
        <div className={ui.stack}>
          <p className={ui.text}>The tour shows each place of the site in a few steps.</p>
          <Button quiet onClick={onTour}>
            Start the tour
          </Button>
        </div>
      </Section>

      <Section title="Sign out">
        <div className={ui.stack}>
          <p className={ui.text}>Sign out when you use a phone or a computer that is not yours.</p>
          {signOutAction.message}
          <Button
            quiet
            busy={signOutAction.busy}
            onClick={() =>
              void signOutAction.run(async () => {
                await onSignOut();
                return undefined;
              })
            }
          >
            {signOutAction.busy ? "Signing out…" : "Sign out"}
          </Button>
        </div>
      </Section>
    </div>
  );
}
