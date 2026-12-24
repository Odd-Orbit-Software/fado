import { eq } from "drizzle-orm";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { account, family } from "../src/db/schema.ts";
import { sendDigest } from "../src/features/digest/digest.ts";
import { startTestApp, type TestApp } from "./harness.ts";

type Browser = ReturnType<TestApp["browser"]>;

let t: TestApp;
let nora: Browser;
let sean: Browser;
let noraId: string;

/** The first Sunday after now, at 09:00 on the clock of the server. */
function nextSunday() {
  const day = new Date();
  day.setUTCHours(9, 0, 0, 0);
  do {
    day.setUTCDate(day.getUTCDate() + 1);
  } while (day.getUTCDay() !== 0);
  return day;
}
const sunday = nextSunday();
const later = (days: number, hours = 0) =>
  new Date(sunday.getTime() + (days * 24 + hours) * 60 * 60 * 1000);
const services = () => ({ db: t.db, mailer: t.mailer, config: t.config });
/** Makes each account older than the week, so that "joined the site" is not news. */
const oldAccounts = () => t.db.update(account).set({ createdAt: new Date("2026-01-01T10:00:00Z") });

beforeEach(async () => {
  t = await startTestApp();
  await t.db.insert(family).values({ name: "The Test Family", setupCompletedAt: new Date() });
  noraId = (await t.addAccount({ email: "nora@example.com", name: "Nora" })).id;
  nora = t.browser();
  await nora.signInAs(noraId);
  sean = t.browser();
  await sean.signInAs((await t.addAccount({ email: "sean@example.com", name: "Seán" })).id);
  await t.addAccount({ email: "maire@example.com", name: "Máire" });
  await oldAccounts();
});
afterEach(() => t.close());

async function addNews() {
  const albumId = (await nora.mutate("album.create", { name: "Dingle", date: null })).data.id;
  for (const background of ["#786040", "#204060"]) {
    await nora.request({
      method: "POST",
      url: `/api/media/album/${albumId}/photos`,
      body: await sharp({ create: { width: 300, height: 200, channels: 3, background } })
        .jpeg()
        .toBuffer(),
      type: "application/octet-stream",
    });
  }
  const storyId = (
    await sean.mutate("story.create", {
      title: "The hay shed",
      date: "1976",
      body: "Smoke.",
      mentions: [],
      alsoPeople: [],
      ignoredNames: [],
    })
  ).data.id;
  return { albumId, storyId };
}

describe("the weekly email", () => {
  it("tells each member what the other members put on the site", async () => {
    const { albumId, storyId } = await addNews();
    await nora.mutate("tree.addPerson", {
      fields: {
        givenName: "Rose",
        familyName: null,
        birthFamilyName: null,
        knownAs: null,
        sex: null,
        birthDate: null,
        birthPlace: null,
        deathDate: null,
        deathPlace: null,
        isLiving: true,
      },
    });
    await sean.mutate("event.create", {
      title: "Dinner",
      date: later(3).toISOString().slice(0, 10),
      time: "14:00",
      place: "",
      details: "",
      tell: false,
    });

    await sean.mutate("comment.add", { on: { storyId }, body: "I was there." });
    await sean.mutate("comment.add", { on: { storyId }, body: "So was Mick." });

    // Not on a Saturday, and not in the night.
    expect(await sendDigest(services(), later(-1))).toBe(0);
    expect(await sendDigest(services(), later(0, -4))).toBe(0);
    expect(await sendDigest(services(), sunday)).toBe(3);

    const mail = (to: string) => t.sent.find((one) => one.to === to)?.text ?? "";
    expect(t.sent[0]?.subject).toBe("New this week on The Test Family");
    // The third member reads all the news.
    const all = mail("maire@example.com");
    expect(all).toContain("Nora added 2 photos to the album “Dingle”:");
    expect(all).toContain(`${t.config.publicUrl}/photos/${albumId}`);
    expect(all).toContain("Seán wrote the story “The hay shed”:");
    expect(all).toContain(`${t.config.publicUrl}/stories/${storyId}`);
    expect(all).toContain("Nora added 1 person to the family tree:");
    expect(all).toContain("Seán wrote 2 comments on the story “The hay shed”:");
    expect(all).toContain("The family has these events in the next week.");
    expect(all).toContain("Dinner, ");
    expect(all).toContain(`${t.config.publicUrl}/you`);
    // A member does not read about their own work.
    expect(mail("nora@example.com")).not.toContain("Nora added");
    expect(mail("nora@example.com")).toContain("Seán wrote the story");
    expect(mail("sean@example.com")).not.toContain("Seán wrote");

    // One email each week.
    expect(await sendDigest(services(), later(0, 1))).toBe(0);
    expect(t.sent).toHaveLength(3);
  });

  it("sends nothing when nothing is new, and nothing to a member who stopped it", async () => {
    // The Sunday before today.
    expect(await sendDigest(services(), later(-7))).toBe(0);
    expect(t.sent).toHaveLength(0);

    await addNews();
    expect((await sean.mutate("auth.setDigestMail", { on: false })).data.digestMail).toBe(false);
    // The news is from after the last email, so the email of the next week has it.
    expect(await sendDigest(services(), sunday)).toBe(2);
    expect(t.sent.map((mail) => mail.to).sort()).toEqual(["maire@example.com", "nora@example.com"]);
    // The member who made all the news of a week gets no email.
    expect(t.sent.find((mail) => mail.to === "nora@example.com")?.text).not.toContain("Dingle");
  });

  it("does not tell about removed things, and tells who joined", async () => {
    const { albumId, storyId } = await addNews();
    await nora.mutate("album.remove", { id: albumId });
    await sean.mutate("story.remove", { id: storyId });
    expect(await sendDigest(services(), sunday)).toBe(0);

    await t.db
      .update(account)
      .set({ createdAt: later(2) })
      .where(eq(account.id, noraId));
    expect(await sendDigest(services(), later(7))).toBe(2);
    expect(t.sent[0]?.text).toContain("Nora joined the site.");
    expect(t.sent.map((mail) => mail.to)).not.toContain("nora@example.com");
  });
});
