import { addDays, dayOfDate } from "@app/shared";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { account, event, family, partnership } from "../src/db/schema.ts";
import { sendReminders } from "../src/features/events/reminders.ts";
import { PUBLIC_URL, startTestApp, type TestApp } from "./harness.ts";

let t: TestApp;
let nora: ReturnType<TestApp["browser"]>;
let sean: ReturnType<TestApp["browser"]>;
let seanId: string;

const FIELDS = {
  title: "Peg’s 90th birthday",
  date: "2027-01-16",
  time: "19:30",
  place: "The Skellig Hotel, Dingle",
  details: "Dinner at half past seven.\n\nBring old photos.",
};

beforeEach(async () => {
  t = await startTestApp();
  await t.db.insert(family).values({ name: "The Test Family", setupCompletedAt: new Date() });
  nora = t.browser();
  await nora.signInAs((await t.addAccount({ email: "nora@example.com", name: "Nora" })).id);
  sean = t.browser();
  seanId = (await t.addAccount({ email: "sean@example.com", name: "Seán" })).id;
  await sean.signInAs(seanId);
  await t.addAccount({ email: "maire@example.com", name: "Máire" });
});
afterEach(() => t.close());

async function add(fields: Record<string, unknown> = {}) {
  const created = await nora.mutate("event.create", { ...FIELDS, tell: false, ...fields });
  expect(created.message).toBeUndefined();
  await t.idle();
  return created.data.id as string;
}
const read = async (id: string) => (await sean.query("event.get", { id })).data;

describe("events", () => {
  it("adds an event that each member reads, and the member who added it comes", async () => {
    const id = await add();
    expect(await read(id)).toMatchObject({
      ...FIELDS,
      createdByName: "Nora",
      myAnswer: null,
      going: ["Nora"],
      notGoing: [],
      noAnswer: ["Máire", "Seán"],
    });
    expect((await t.browser().query("event.get", { id })).status).toBe(401);
    expect(t.sent).toHaveLength(0);
  });

  it("refuses an event with no name or with a day that does not exist", async () => {
    expect((await nora.mutate("event.create", { ...FIELDS, tell: false, title: " " })).status).toBe(
      400,
    );
    expect(
      (await nora.mutate("event.create", { ...FIELDS, tell: false, date: "2027-02-30" })).status,
    ).toBe(400);
  });

  it("lists the events in the order of the days, with the answer of the member", async () => {
    const later = await add({ title: "Later", date: "2027-03-01", time: null });
    const first = await add();
    await sean.mutate("event.answer", { id: first, going: true });
    await sean.mutate("event.answer", { id: later, going: false });
    expect((await sean.query("event.list")).data).toMatchObject([
      { id: first, title: FIELDS.title, goingCount: 2, myAnswer: true },
      { id: later, title: "Later", time: null, goingCount: 1, myAnswer: false },
    ]);
  });

  it("keeps, changes and removes the answer of a member", async () => {
    const id = await add();
    await sean.mutate("event.answer", { id, going: false });
    expect(await read(id)).toMatchObject({
      myAnswer: false,
      notGoing: ["Seán"],
      noAnswer: ["Máire"],
    });
    await sean.mutate("event.answer", { id, going: true });
    expect(await read(id)).toMatchObject({ myAnswer: true, going: ["Nora", "Seán"], notGoing: [] });
    await sean.mutate("event.answer", { id, going: null });
    expect(await read(id)).toMatchObject({ myAnswer: null, going: ["Nora"] });
  });

  it("tells the other members who want the emails about a new event", async () => {
    await t.db
      .update(account)
      .set({ eventMail: false })
      .where(eq(account.email, "maire@example.com"));
    const id = await add({ tell: true });
    expect(t.sent.map((mail) => mail.to)).toEqual(["sean@example.com"]);
    const [mail] = t.sent;
    expect(mail?.subject).toBe("Peg’s 90th birthday: Saturday 16 January 2027 at 7:30 pm");
    expect(mail?.text).toContain("Nora added an event to The Test Family:");
    expect(mail?.text).toContain("The Skellig Hotel, Dingle");
    expect(mail?.text).toContain("Bring old photos.");
    expect(mail?.text).toContain(`${PUBLIC_URL}/events/${id}`);
    expect(mail?.text).toContain(`${PUBLIC_URL}/you`);
  });

  it("changes an event, and tells the family only when the member asks for it", async () => {
    const id = await add();
    const changed = { ...FIELDS, date: "2027-01-17", place: "At home" };
    expect(
      (await sean.mutate("event.update", { id, ...changed, tell: false })).message,
    ).toBeUndefined();
    await t.idle();
    expect(t.sent).toHaveLength(0);
    expect(await read(id)).toMatchObject(changed);
    await sean.mutate("event.update", { id, ...changed, time: null, tell: true });
    await t.idle();
    expect(t.sent.map((mail) => `${mail.to} ${mail.subject}`).sort()).toEqual([
      "maire@example.com Changed: Peg’s 90th birthday",
      "nora@example.com Changed: Peg’s 90th birthday",
    ]);
    expect(t.sent[0]?.text).toContain("Sunday 17 January 2027\n");
  });

  it("cancels an event and puts it back with its answers", async () => {
    const id = await add();
    await sean.mutate("event.answer", { id, going: true });
    expect((await sean.mutate("event.remove", { id, tell: true })).message).toBeUndefined();
    await t.idle();
    expect(t.sent.map((mail) => mail.subject)).toEqual([
      "Cancelled: Peg’s 90th birthday",
      "Cancelled: Peg’s 90th birthday",
    ]);
    expect((await sean.query("event.get", { id })).status).toBe(404);
    expect((await sean.query("event.list")).data).toEqual([]);
    expect((await sean.mutate("event.answer", { id, going: false })).status).toBe(404);
    expect((await nora.mutate("event.restore", { id })).message).toBeUndefined();
    expect(await read(id)).toMatchObject({ going: ["Nora", "Seán"] });
    expect((await nora.mutate("event.restore", { id })).status).toBe(404);
  });

  it("gives an event as a calendar file to a member only", async () => {
    const id = await add({ title: "Dinner; bring photos, please" });
    const url = `/api/events/${id}/calendar.ics`;
    expect((await t.browser().request({ method: "GET", url })).statusCode).toBe(401);
    const file = await sean.request({ method: "GET", url });
    expect(file.statusCode).toBe(200);
    expect(file.headers["content-type"]).toBe("text/calendar; charset=utf-8");
    expect(file.body).toContain("DTSTART:20270116T193000\r\n");
    expect(file.body).toContain("DTEND:20270116T203000\r\n");
    expect(file.body).toContain("SUMMARY:Dinner\\; bring photos\\, please\r\n");
    expect(file.body).toContain("LOCATION:The Skellig Hotel\\, Dingle\r\n");
    expect(file.body.split("\r\n").every((line) => Buffer.byteLength(line) <= 75)).toBe(true);

    const day = await add({ time: null });
    const all = await sean.request({ method: "GET", url: `/api/events/${day}/calendar.ics` });
    expect(all.body).toContain("DTSTART;VALUE=DATE:20270116\r\nDTEND;VALUE=DATE:20270117\r\n");
    expect(
      (await sean.request({ method: "GET", url: "/api/events/not-an-id/calendar.ics" })).statusCode,
    ).toBe(404);
  });

  it("offers the tour to a member until the member finishes it or stops it", async () => {
    expect((await sean.query("auth.me")).data).toMatchObject({ needsTour: true });
    expect((await sean.mutate("auth.finishTour")).data).toMatchObject({ needsTour: false });
    expect((await sean.query("auth.me")).data).toMatchObject({ needsTour: false });
    expect((await nora.query("auth.me")).data).toMatchObject({ needsTour: true });
    expect((await t.browser().mutate("auth.finishTour")).status).toBe(401);
  });

  it("keeps the choice of a member to get no emails about events", async () => {
    expect((await sean.query("auth.me")).data).toMatchObject({ eventMail: true });
    expect((await sean.mutate("auth.setEventMail", { on: false })).data).toMatchObject({
      eventMail: false,
    });
    expect((await sean.query("auth.me")).data).toMatchObject({ eventMail: false });
  });
});

describe("reminders for events", () => {
  const services = () => ({ db: t.db, mailer: t.mailer, config: t.config });
  const at = (iso: string) => new Date(iso);
  /** Makes the event one that the family knows for a long time. */
  const old = (id: string) =>
    t.db
      .update(event)
      .set({ createdAt: at("2026-11-01T10:00:00Z") })
      .where(eq(event.id, id));

  it("reminds the family two days before, one time, and not the members who cannot come", async () => {
    const id = await add();
    await old(id);
    await sean.mutate("event.answer", { id, going: false });
    expect(await sendReminders(services(), at("2027-01-13T09:00:00Z"))).toBe(0);
    // The night is too early for an email.
    expect(await sendReminders(services(), at("2027-01-14T05:00:00Z"))).toBe(0);
    expect(await sendReminders(services(), at("2027-01-14T09:00:00Z"))).toBe(1);
    expect(t.sent.map((mail) => `${mail.to} ${mail.subject}`).sort()).toEqual([
      "maire@example.com In 2 days: Peg’s 90th birthday",
      "nora@example.com In 2 days: Peg’s 90th birthday",
    ]);
    expect(await sendReminders(services(), at("2027-01-15T09:00:00Z"))).toBe(0);
    expect(t.sent).toHaveLength(2);
  });

  it("sends no reminder for a new event, a cancelled event or an event of today", async () => {
    const fresh = await add();
    await t.db
      .update(event)
      .set({ createdAt: at("2027-01-14T08:00:00Z") })
      .where(eq(event.id, fresh));
    const cancelled = await add();
    await old(cancelled);
    await nora.mutate("event.remove", { id: cancelled, tell: false });
    expect(await sendReminders(services(), at("2027-01-15T09:00:00Z"))).toBe(0);
    const today = await add();
    await old(today);
    expect(await sendReminders(services(), at("2027-01-16T09:00:00Z"))).toBe(0);
    expect(t.sent).toHaveLength(0);
  });

  it("reminds again when the event moves to a new day", async () => {
    const id = await add();
    await old(id);
    expect(await sendReminders(services(), at("2027-01-15T09:00:00Z"))).toBe(1);
    expect(t.sent[0]?.subject).toBe("Tomorrow: Peg’s 90th birthday");
    await nora.mutate("event.update", { id, ...FIELDS, date: "2027-02-20", tell: false });
    expect(await sendReminders(services(), at("2027-02-18T09:00:00Z"))).toBe(1);
  });
});

describe("the family calendar for a calendar program", () => {
  const person = (givenName: string, birthDate: string | null, isLiving = true) => ({
    fields: {
      givenName,
      familyName: "Daly",
      birthFamilyName: null,
      knownAs: null,
      sex: null,
      birthDate,
      birthPlace: null,
      deathDate: isLiving ? null : "2001-03-02",
      deathPlace: null,
      isLiving,
    },
  });
  const pathOf = (url: string) => url.slice(PUBLIC_URL.length);

  it("gives the events, the birthdays and the anniversaries with no sign-in", async () => {
    // The file has the events from one year before today, so the test counts from today.
    const soon = addDays(dayOfDate(new Date()), 20);
    const id = await add({ date: soon });
    await add({ title: "A dinner of long ago", date: "2020-05-01", time: null });
    const peg = (await nora.mutate("tree.addPerson", person("Peg", "1937-01-16"))).data.id;
    const joe = (
      await nora.mutate("tree.addPerson", {
        ...person("Joe", "1935-06-02"),
        relation: { as: "partner", of: peg },
      })
    ).data.id;
    await nora.mutate("tree.addPerson", person("Una", "1940"));
    await nora.mutate("tree.addPerson", person("Tom", "1905-04-04", false));
    await t.db.update(partnership).set({ startDate: "1959-09-12" });

    expect((await nora.query("event.feed")).data).toEqual({ url: null });
    const { url } = (await nora.mutate("event.makeFeed")).data;
    expect(url).toMatch(new RegExp(`^${PUBLIC_URL}/api/calendar/[\\w-]{40,}\\.ics$`));
    expect((await nora.query("event.feed")).data).toEqual({ url });
    // The address of a member is not the address of a second member.
    expect((await sean.query("event.feed")).data).toEqual({ url: null });

    // A calendar program has no cookie.
    const file = await t.browser().request({ method: "GET", url: pathOf(url) });
    expect(file.statusCode).toBe(200);
    expect(file.headers["content-type"]).toBe("text/calendar; charset=utf-8");
    expect(file.headers["cache-control"]).toBe("private, no-store");
    const text = file.body.replaceAll("\r\n ", "");
    expect(text).toContain("X-WR-CALNAME:The Test Family");
    expect(text).toContain(`UID:${id}@family-site`);
    expect(text).toContain("SUMMARY:Peg’s 90th birthday");
    expect(text).toContain(`DTSTART:${soon.replaceAll("-", "")}T193000`);
    // An event of more than one year before today is not in the file.
    expect(text).not.toContain("A dinner of long ago");
    // A birthday comes each year, from the day of birth.
    expect(text).toContain(`UID:birthday-${peg}@family-site`);
    expect(text).toContain(
      "DTSTART;VALUE=DATE:19370116\r\nDTEND;VALUE=DATE:19370117\r\nRRULE:FREQ=YEARLY",
    );
    expect(text).toContain("SUMMARY:Birthday of Peg Daly");
    expect(text).toContain(`UID:birthday-${joe}@family-site`);
    // The tree does not know the day of Una. Tom is not alive.
    expect(text).not.toContain("Una Daly");
    expect(text).not.toContain("Tom Daly");
    expect(text).toContain("DTSTART;VALUE=DATE:19590912");
    expect(text).toMatch(/SUMMARY:Wedding anniversary of (Peg and Joe|Joe and Peg)/);
    expect(text.endsWith("END:VCALENDAR\r\n")).toBe(true);
    for (const line of file.body.split("\r\n")) {
      expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
    }
  });

  it("stops the old address when the member makes a new address or stops it", async () => {
    const first = (await nora.mutate("event.makeFeed")).data.url;
    const second = (await nora.mutate("event.makeFeed")).data.url;
    expect(second).not.toBe(first);
    const get = (url: string) => t.browser().request({ method: "GET", url: pathOf(url) });
    expect((await get(first)).statusCode).toBe(404);
    expect((await get(second)).statusCode).toBe(200);

    expect((await nora.mutate("event.stopFeed")).data).toEqual({ url: null });
    expect((await get(second)).statusCode).toBe(404);
    expect((await get(`${PUBLIC_URL}/api/calendar/short.ics`)).statusCode).toBe(404);
    expect((await get(`${PUBLIC_URL}/api/calendar/${"x".repeat(43)}`)).statusCode).toBe(404);
    // A visitor cannot make an address.
    expect((await t.browser().mutate("event.makeFeed")).status).toBe(401);
  });

  it("hides the secret part of the address from the log", async () => {
    const { hideFeedToken } = await import("../src/features/events/feed-url.ts");
    expect(hideFeedToken("/api/calendar/abcDEF123.ics")).toBe("/api/calendar/[secret]");
    expect(hideFeedToken("/api/events/1/calendar.ics")).toBe("/api/events/1/calendar.ics");
  });
});
