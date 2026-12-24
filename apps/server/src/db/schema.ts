import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const expiresAt = () => timestamp("expires_at", { withTimezone: true }).notNull();

/**
 * The family that owns this install. One install has one family,
 * so this table has one row at most. The check keeps it to one row.
 */
export const family = pgTable(
  "family",
  {
    id: smallint("id").primaryKey().default(1),
    /** The name as the site shows it, for example "The McKinney Family". */
    name: text("name").notNull(),
    /** The path of the crest image in the media folder. */
    crestPath: text("crest_path"),
    /** Null until the first admin completes the setup sequence. */
    setupCompletedAt: timestamp("setup_completed_at", { withTimezone: true }),
    /** When the server sent the weekly email the last time. Null when it sent none. */
    digestSentAt: timestamp("digest_sent_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [check("family_single_row", sql`${table.id} = 1`)],
);

/** The login of one member. An account is not a person on the tree. */
export const account = pgTable("account", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** Always lower case. */
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  role: text("role", { enum: ["admin", "member"] })
    .notNull()
    .default("member"),
  picturePath: text("picture_path"),
  /** Null when the member logs in with email links only. */
  passwordHash: text("password_hash"),
  /** The person on the tree who this member is. The tree shows each relative in relation to this person. */
  personId: uuid("person_id").references(() => person.id, { onDelete: "set null" }),
  /** False when the member does not want the emails about family events. */
  eventMail: boolean("event_mail").notNull().default(true),
  /** False when the member does not want the weekly email about what is new. */
  digestMail: boolean("digest_mail").notNull().default(true),
  /** The phone number that the member gives to the family. Empty for none. */
  phone: text("phone").notNull().default(""),
  /** The home address that the member gives to the family, in a few lines. Empty for none. */
  address: text("address").notNull().default(""),
  /** True when the other members can see the email address of the member. */
  showEmail: boolean("show_email").notNull().default(false),
  /**
   * The secret part of the address of the family calendar for this member.
   * A calendar program uses the address with no sign-in. Null when the member has no address.
   */
  calendarToken: text("calendar_token").unique(),
  /** When the member finished or stopped the tour of the site. Null for a member who did not see it. */
  tourDoneAt: timestamp("tour_done_at", { withTimezone: true }),
  createdAt: createdAt(),
});

/** One browser where a member is logged in. The cookie holds the token. The table holds its hash. */
export const session = pgTable("session", {
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: uuid("account_id")
    .notNull()
    .references(() => account.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  createdAt: createdAt(),
  expiresAt: expiresAt(),
});

/** A login link that the server sent by email. A link works one time. */
export const loginLink = pgTable(
  "login_link",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => account.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    /**
     * For a member who changes their email address: the new address, always lower case.
     * The link went to this address. When the member uses the link, the account gets the address.
     */
    newEmail: text("new_email"),
    createdAt: createdAt(),
    expiresAt: expiresAt(),
    usedAt: timestamp("used_at", { withTimezone: true }),
  },
  (table) => [index("login_link_account_created").on(table.accountId, table.createdAt)],
);

/** An invite from a member to a relative who has no account. */
export const invite = pgTable("invite", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** Always lower case. */
  email: text("email").notNull(),
  invitedBy: uuid("invited_by")
    .notNull()
    .references(() => account.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  createdAt: createdAt(),
  expiresAt: expiresAt(),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
});

/**
 * A person on the family tree, living or dead. Most people on the tree have no account.
 * A date is text in the form "1902", "1902-03" or "1902-03-14", because a family
 * does not always know the day.
 */
export const person = pgTable("person", {
  id: uuid("id").primaryKey().defaultRandom(),
  givenName: text("given_name").notNull(),
  familyName: text("family_name"),
  /** The family name at birth, if it changed later. */
  birthFamilyName: text("birth_family_name"),
  /** The name that the family uses, for example "Nana Kit". */
  knownAs: text("known_as"),
  sex: text("sex", { enum: ["female", "male"] }),
  birthDate: text("birth_date"),
  birthPlace: text("birth_place"),
  deathDate: text("death_date"),
  deathPlace: text("death_place"),
  isLiving: boolean("is_living").notNull().default(true),
  photoPath: text("photo_path"),
  /** When an admin locked the person. Only an admin can change a locked person. */
  lockedAt: timestamp("locked_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Says that one person is a parent of another person. */
export const parentLink = pgTable(
  "parent_link",
  {
    parentId: uuid("parent_id")
      .notNull()
      .references(() => person.id, { onDelete: "cascade" }),
    childId: uuid("child_id")
      .notNull()
      .references(() => person.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["birth", "adoptive", "step", "foster"] })
      .notNull()
      .default("birth"),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.parentId, table.childId] }),
    index("parent_link_child").on(table.childId),
    check("parent_link_not_self", sql`${table.parentId} <> ${table.childId}`),
  ],
);

/** Two people who are or were a couple. The person with the smaller id is always person A. */
export const partnership = pgTable(
  "partnership",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    personAId: uuid("person_a_id")
      .notNull()
      .references(() => person.id, { onDelete: "cascade" }),
    personBId: uuid("person_b_id")
      .notNull()
      .references(() => person.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["married", "partners"] })
      .notNull()
      .default("married"),
    startDate: text("start_date"),
    endDate: text("end_date"),
    createdAt: createdAt(),
  },
  (table) => [
    unique("partnership_pair").on(table.personAId, table.personBId),
    index("partnership_person_b").on(table.personBId),
    check("partnership_order", sql`${table.personAId} < ${table.personBId}`),
  ],
);

/**
 * A file that a member added to a person, for example a certificate or a letter.
 * The bytes of the file are in the media folder.
 */
export const personFile = pgTable(
  "person_file",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    personId: uuid("person_id")
      .notNull()
      .references(() => person.id, { onDelete: "cascade" }),
    /** The name that the member gave to the file, for example "Birth certificate". */
    name: text("name").notNull(),
    /** The type that the server found in the bytes of the file. */
    mime: text("mime").notNull(),
    /** The size in bytes. */
    size: integer("size").notNull(),
    /** The place of the file in the media folder. */
    path: text("path").notNull(),
    /** Null when the account does not exist any more. */
    addedBy: uuid("added_by").references(() => account.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (table) => [index("person_file_person").on(table.personId)],
);

/**
 * A date in the life of a person that a member added, for example "Moved to Dublin".
 * The births, the weddings and the deaths are not here: the tree has them already.
 */
export const personMilestone = pgTable(
  "person_milestone",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    personId: uuid("person_id")
      .notNull()
      .references(() => person.id, { onDelete: "cascade" }),
    /** A year, a year and a month, or a full date. */
    date: text("date").notNull(),
    /** What happened, in the words of the member. */
    text: text("text").notNull(),
    /** Null when the account does not exist any more. */
    addedBy: uuid("added_by").references(() => account.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("person_milestone_person").on(table.personId)],
);

/**
 * A photo album. Each member sees each album. A member can share one album with guests:
 * the guests get a link and a password.
 */
export const album = pgTable("album", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  /** When the photos are from, in the form "1978", "1978-07" or "1978-07-14". */
  date: text("date"),
  /** The photo that shows the album in a list. Null means the first photo. */
  coverPhotoId: uuid("cover_photo_id"),
  /** The secret part of the link for guests. Null when the album is not shared. */
  shareToken: text("share_token").unique(),
  /**
   * The password for guests. The site makes it, so it is never a password that a member
   * uses in a different place. It is not a hash, because each member must be able to read it again.
   */
  sharePassword: text("share_password"),
  sharedBy: uuid("shared_by").references(() => account.id, { onDelete: "set null" }),
  sharedAt: timestamp("shared_at", { withTimezone: true }),
  /** Null when the account does not exist any more. */
  createdBy: uuid("created_by").references(() => account.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  /** When a member removed the album. A removed album can come back. */
  removedAt: timestamp("removed_at", { withTimezone: true }),
});

/**
 * One photo. It is in an album, with a story or with a recipe: in one of the three only.
 * The bytes of the photo are in the media folder, in two sizes.
 */
export const photo = pgTable(
  "photo",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    albumId: uuid("album_id").references(() => album.id, { onDelete: "cascade" }),
    storyId: uuid("story_id").references((): AnyPgColumn => story.id, { onDelete: "cascade" }),
    recipeId: uuid("recipe_id").references((): AnyPgColumn => recipe.id, { onDelete: "cascade" }),
    /** The order of the photos in the album, with the story or with the recipe. */
    seq: bigint("seq", { mode: "number" }).notNull().generatedAlwaysAsIdentity(),
    /** The place of the large picture in the media folder. */
    path: text("path").notNull(),
    /** The place of the small picture in the media folder. */
    smallPath: text("small_path").notNull(),
    /** The size of the large picture in pixels. */
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    caption: text("caption"),
    /** Null when the account does not exist any more. */
    addedBy: uuid("added_by").references(() => account.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    /** When a member removed the photo. A removed photo can come back. */
    removedAt: timestamp("removed_at", { withTimezone: true }),
  },
  (table) => [
    index("photo_album_seq").on(table.albumId, table.seq),
    index("photo_story_seq").on(table.storyId, table.seq),
    index("photo_recipe_seq").on(table.recipeId, table.seq),
    check(
      "photo_one_home",
      sql`num_nonnulls(${table.albumId}, ${table.storyId}, ${table.recipeId}) = 1`,
    ),
  ],
);

/**
 * A person of the tree who is in a photo. The id of the person has no database link,
 * as in a story: if a member removes the person and then undoes that change, the photos stay.
 */
export const photoPerson = pgTable(
  "photo_person",
  {
    photoId: uuid("photo_id")
      .notNull()
      .references(() => photo.id, { onDelete: "cascade" }),
    personId: uuid("person_id").notNull(),
    addedBy: uuid("added_by").references(() => account.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.photoId, table.personId] }),
    index("photo_person_person").on(table.personId),
  ],
);

/**
 * A guest who typed the password of a shared album. The cookie of the guest has the token.
 * One token can open more than one album.
 */
export const guestSession = pgTable(
  "guest_session",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    albumId: uuid("album_id")
      .notNull()
      .references(() => album.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    createdAt: createdAt(),
    expiresAt: expiresAt(),
  },
  (table) => [unique("guest_session_token_album").on(table.tokenHash, table.albumId)],
);

/**
 * One change that a member made to the tree. The rows let the family see who
 * changed what, and let a member undo a change. The changes of one action have
 * the same `actionId`, and an undo reverses them together.
 */
export const treeChange = pgTable(
  "tree_change",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /**
     * The order of the changes. The changes of one action have the same time,
     * so the time cannot give the order.
     */
    seq: bigint("seq", { mode: "number" }).notNull().generatedAlwaysAsIdentity(),
    actionId: uuid("action_id").notNull(),
    /** Null when the account does not exist any more. */
    accountId: uuid("account_id").references(() => account.id, { onDelete: "set null" }),
    /** `accountLink` is the link from an account to the person on the tree who is that member. */
    entity: text("entity", {
      enum: ["person", "parentLink", "partnership", "accountLink", "personFile", "personMilestone"],
    }).notNull(),
    /** The row before the change. Null when the change made the row. */
    before: jsonb("before"),
    /** The row after the change. Null when the change removed the row. */
    after: jsonb("after"),
    /** A short description for the history page, for example "added Nora Kelly". */
    summary: text("summary").notNull(),
    createdAt: createdAt(),
    /** When a member reversed this change. */
    undoneAt: timestamp("undone_at", { withTimezone: true }),
  },
  (table) => [
    index("tree_change_action").on(table.actionId),
    index("tree_change_seq").on(table.seq),
  ],
);

/** The linked names and the other people of a story, as the database keeps them. */
type StoryMentionRow = { name: string; personId: string };

/**
 * One piece of the family history. The text is plain: an empty line starts a new paragraph.
 * A person of a story has no foreign key, so a link comes back when a member puts a removed person back.
 */
export const story = pgTable("story", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  /** When the story happened, in the form "1976", "1976-08" or "1976-08-14". Null when the family does not know. */
  date: text("date"),
  body: text("body").notNull(),
  /** The names in the text that a member linked to a person. */
  mentions: jsonb("mentions").$type<StoryMentionRow[]>().notNull().default([]),
  /** The ids of people who are in the story but whose names are not in the text. */
  alsoPeople: jsonb("also_people").$type<string[]>().notNull().default([]),
  /** Words that look like a name of the tree but are not. The editor does not ask about them again. */
  ignoredNames: jsonb("ignored_names").$type<string[]>().notNull().default([]),
  /** Null when the account does not exist any more. */
  createdBy: uuid("created_by").references(() => account.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  updatedBy: uuid("updated_by").references(() => account.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  /** When a member removed the story. A removed story can come back. */
  removedAt: timestamp("removed_at", { withTimezone: true }),
});

/** A story as it was before a member changed it. A member can put an earlier version back. */
export const storyVersion = pgTable(
  "story_version",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    storyId: uuid("story_id")
      .notNull()
      .references(() => story.id, { onDelete: "cascade" }),
    seq: bigint("seq", { mode: "number" }).notNull().generatedAlwaysAsIdentity(),
    title: text("title").notNull(),
    date: text("date"),
    body: text("body").notNull(),
    mentions: jsonb("mentions").$type<StoryMentionRow[]>().notNull(),
    alsoPeople: jsonb("also_people").$type<string[]>().notNull(),
    ignoredNames: jsonb("ignored_names").$type<string[]>().notNull(),
    /** Who wrote this version, and when. */
    writtenBy: uuid("written_by").references(() => account.id, { onDelete: "set null" }),
    writtenAt: timestamp("written_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("story_version_story_seq").on(table.storyId, table.seq)],
);

/**
 * A family recipe. The id of the person has no database link, as in a story:
 * if a member removes the person and then undoes that change, the recipe stays.
 */
export const recipe = pgTable("recipe", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  /** The person on the tree whose recipe it is. Null when it is the recipe of no one person. */
  personId: uuid("person_id"),
  /** Where the recipe comes from, and when the family makes it. */
  note: text("note").notNull().default(""),
  /** How much the recipe makes, in the words of the member. */
  serves: text("serves").notNull().default(""),
  ingredients: jsonb("ingredients").$type<string[]>().notNull(),
  steps: jsonb("steps").$type<string[]>().notNull(),
  /** Null when the account does not exist any more. */
  createdBy: uuid("created_by").references(() => account.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  updatedBy: uuid("updated_by").references(() => account.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  /** When a member removed the recipe. A removed recipe can come back. */
  removedAt: timestamp("removed_at", { withTimezone: true }),
});

/** A recipe as it was before a member changed it. A member can put an earlier version back. */
export const recipeVersion = pgTable(
  "recipe_version",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    recipeId: uuid("recipe_id")
      .notNull()
      .references(() => recipe.id, { onDelete: "cascade" }),
    seq: bigint("seq", { mode: "number" }).notNull().generatedAlwaysAsIdentity(),
    title: text("title").notNull(),
    personId: uuid("person_id"),
    note: text("note").notNull(),
    serves: text("serves").notNull(),
    ingredients: jsonb("ingredients").$type<string[]>().notNull(),
    steps: jsonb("steps").$type<string[]>().notNull(),
    /** Who wrote this version, and when. */
    writtenBy: uuid("written_by").references(() => account.id, { onDelete: "set null" }),
    writtenAt: timestamp("written_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("recipe_version_recipe_seq").on(table.recipeId, table.seq)],
);

/** A recipe that is part of a story, for example the pudding of a story about one Christmas. */
export const recipeStory = pgTable(
  "recipe_story",
  {
    recipeId: uuid("recipe_id")
      .notNull()
      .references(() => recipe.id, { onDelete: "cascade" }),
    storyId: uuid("story_id")
      .notNull()
      .references(() => story.id, { onDelete: "cascade" }),
    addedBy: uuid("added_by").references(() => account.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.recipeId, table.storyId] }),
    index("recipe_story_story").on(table.storyId),
  ],
);

/**
 * A day that the family plans together. The day and the time are those on the clocks
 * at the place of the event. They have no time zone.
 */
export const event = pgTable(
  "event",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull(),
    /** The day, in the form "2027-01-16". */
    date: text("date").notNull(),
    /** The start time, in the form "19:30". Null when the event has no start time. */
    time: text("time"),
    place: text("place").notNull().default(""),
    details: text("details").notNull().default(""),
    /** Null when the account does not exist any more. */
    createdBy: uuid("created_by").references(() => account.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedBy: uuid("updated_by").references(() => account.id, { onDelete: "set null" }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    /** When a member cancelled the event. A cancelled event can come back. */
    removedAt: timestamp("removed_at", { withTimezone: true }),
    /** When the server sent the reminder for the day. Null when it did not send one. */
    reminderSentAt: timestamp("reminder_sent_at", { withTimezone: true }),
  },
  (table) => [index("event_date").on(table.date)],
);

/** The answer of one member to one event: the member comes or does not come. */
export const eventAnswer = pgTable(
  "event_answer",
  {
    eventId: uuid("event_id")
      .notNull()
      .references(() => event.id, { onDelete: "cascade" }),
    accountId: uuid("account_id")
      .notNull()
      .references(() => account.id, { onDelete: "cascade" }),
    going: boolean("going").notNull(),
    answeredAt: timestamp("answered_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.eventId, table.accountId] })],
);

/**
 * A comment of a member on a photo, on a story or on a recipe. It is on one of the three only.
 * A guest of a shared album does not see the comments.
 */
export const comment = pgTable(
  "comment",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    photoId: uuid("photo_id").references(() => photo.id, { onDelete: "cascade" }),
    storyId: uuid("story_id").references(() => story.id, { onDelete: "cascade" }),
    recipeId: uuid("recipe_id").references(() => recipe.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    /** Null when the account does not exist any more. */
    createdBy: uuid("created_by").references(() => account.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (table) => [
    index("comment_photo").on(table.photoId, table.createdAt),
    index("comment_story").on(table.storyId, table.createdAt),
    index("comment_recipe").on(table.recipeId, table.createdAt),
    check(
      "comment_one_home",
      sql`num_nonnulls(${table.photoId}, ${table.storyId}, ${table.recipeId}) = 1`,
    ),
  ],
);

/**
 * A sound recording with a story or with a recipe, for example a relative who tells the story.
 * The bytes are in the media folder, as the member sent them.
 */
export const recording = pgTable(
  "recording",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    storyId: uuid("story_id").references(() => story.id, { onDelete: "cascade" }),
    recipeId: uuid("recipe_id").references(() => recipe.id, { onDelete: "cascade" }),
    /** What the recording is, for example "Peg tells the story". */
    name: text("name").notNull(),
    /** The place of the file in the media folder. */
    path: text("path").notNull(),
    mime: text("mime").notNull(),
    /** The size of the file in bytes. */
    size: integer("size").notNull(),
    /** Null when the account does not exist any more. */
    addedBy: uuid("added_by").references(() => account.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    /** When a member removed the recording. A removed recording can come back. */
    removedAt: timestamp("removed_at", { withTimezone: true }),
  },
  (table) => [
    index("recording_story").on(table.storyId, table.createdAt),
    index("recording_recipe").on(table.recipeId, table.createdAt),
    check("recording_one_home", sql`(${table.storyId} is null) <> (${table.recipeId} is null)`),
  ],
);
