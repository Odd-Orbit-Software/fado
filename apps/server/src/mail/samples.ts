import type { Mail } from "./mailer.ts";
import {
  askRecipeMail,
  askStoryMail,
  cancelledEventMail,
  changedEventMail,
  digestMail,
  emailChangedMail,
  inviteMail,
  loginLinkMail,
  newEmailMail,
  newEventMail,
  reminderEventMail,
} from "./templates.ts";

/**
 * One example of each email of the site, with the data of an invented family.
 * The tests render each of them, and `pnpm mail:samples` sends them to the mail server of the developer.
 */
export function sampleMails(to: string, siteName: string, site: string): Mail[] {
  const event = {
    title: "Peg’s 90th birthday",
    date: "2027-01-16",
    time: "15:00",
    place: "The Skellig Hotel, Dingle",
    details:
      "We will have tea and cake in the function room.\n\nBring your old photos of Nana, and we will put them in an album together.",
  };
  const about = { to, siteName, byName: "Seán Daly", event, settingsUrl: `${site}/you` };
  const url = `${site}/events/1`;
  return [
    loginLinkMail({ to, siteName, url: `${site}/sign-in#token=4mK9pQxZ7vT2cRb8nW5sLhJ3` }),
    newEmailMail({ to, siteName, url: `${site}/confirm-email#token=4mK9pQxZ7vT2cRb8nW5sLhJ3` }),
    emailChangedMail({ to, siteName, newEmail: "nora@new.example" }),
    inviteMail({
      to,
      siteName,
      inviterName: "Nora Daly",
      url: `${site}/invite#token=4mK9pQxZ7vT2cRb8nW5sLhJ3`,
    }),
    newEventMail({ ...about, url }),
    changedEventMail({ ...about, url }),
    cancelledEventMail(about),
    reminderEventMail({ to, siteName, event, url, settingsUrl: `${site}/you`, days: 1 }),
    digestMail({
      to,
      siteName,
      siteUrl: site,
      settingsUrl: `${site}/you`,
      news: [
        {
          text: "Máire Daly wrote the story “The summer the hay shed burned”:",
          title: "The summer the hay shed burned",
          line: "A new story. Máire Daly wrote it.",
          url: `${site}/stories/1`,
        },
        {
          text: "Seán Daly added 14 photos to the album “Dingle, summer 1974”:",
          title: "Dingle, summer 1974",
          line: "14 new photos in this album. Seán Daly added them.",
          url: `${site}/photos/1`,
        },
        {
          text: "Conor Daly added the recipe “Apple tart”:",
          title: "Apple tart",
          line: "A new recipe. Conor Daly added it.",
          url: `${site}/recipes/1`,
        },
        {
          text: "Finn Daly joined the site.",
          title: "Finn Daly",
          line: "A new member of the site.",
        },
      ],
      coming: [
        {
          text: "Peg’s 90th birthday, Saturday 16 January 2027 at 3 pm:",
          title: "Peg’s 90th birthday",
          line: "Saturday 16 January 2027 at 3 pm. The Skellig Hotel, Dingle",
          url,
        },
      ],
    }),
    askStoryMail({
      to,
      siteName,
      byName: "Nora Daly",
      personName: "Peg Daly",
      year: 1958,
      question: "What happened at the regatta?\n\nWho rowed with her?",
      url: `${site}/stories/new/with/1/1958`,
    }),
    askRecipeMail({
      to,
      siteName,
      byName: "Nora Daly",
      personName: "Peg Daly",
      question: "",
      url: `${site}/recipes/new/of/1`,
    }),
  ];
}
