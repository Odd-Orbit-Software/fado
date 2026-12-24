#!/usr/bin/env node
// The versions of the family site: check a branch, and find the release for main.
//
// The version in package.json (the root one) is the version of the next release.
// Each branch that changes code sets it:
//
// - a fix: the patch number (0.1.0 -> 0.1.1)
// - a new feature: the minor number (0.1.1 -> 0.2.0)
// - a change that needs work from the person who runs a site (a setting that
//   goes, a different file of Compose): the major number
//
// The version 0.0.0 means "no release yet". Main never releases it.
//
// Commands:
//
//   version.mjs current           print the version in package.json
//   version.mjs check --base REF  fail if the branch changes code and does not
//                                 set a new version with a changelog section
//   version.mjs release           print the version if main must release it,
//                                 else nothing
//   version.mjs notes VERSION     print the changelog section of VERSION
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const NOT_YET = "0.0.0";
// Changes to these paths alone do not need a new version.
const NO_RELEASE = [
  "docs/",
  "README.md",
  "changelog.md",
  ".github/",
  "scripts/version.mjs",
  "PRODUCT.md",
  "DESIGN.md",
  ".impeccable/",
  "tools/",
];

function fail(message) {
  console.error(message);
  process.exit(1);
}

function current() {
  return JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8")).version ?? "";
}

function parse(version) {
  const parts = VERSION.exec(version);
  if (parts === null) {
    fail(`Not a version: ${version}`);
  }
  return parts.slice(1).map(Number);
}

/** Less than 0 if a is the lower version, 0 if they are equal. */
function compare(a, b) {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

function git(...args) {
  return execFileSync("git", ["-C", ROOT, ...args], { encoding: "utf8" });
}

function latestTag() {
  const tags = git("tag", "--list", "v*")
    .split("\n")
    .filter((tag) => VERSION.test(tag.slice(1)))
    .map((tag) => parse(tag.slice(1)));
  return tags.sort(compare).at(-1) ?? null;
}

function notes(version) {
  const lines = readFileSync(path.join(ROOT, "changelog.md"), "utf8").split("\n");
  const start = lines.findIndex(
    (line) => line === `## ${version}` || line.startsWith(`## ${version} `),
  );
  if (start === -1) {
    return null;
  }
  const length = lines.slice(start + 1).findIndex((line) => line.startsWith("## "));
  return lines
    .slice(start + 1, length === -1 ? undefined : start + 1 + length)
    .join("\n")
    .trim();
}

function check(base) {
  const version = current();
  const now = parse(version);
  const last = latestTag();
  const changed = git("diff", "--name-only", `${base}...HEAD`).split("\n").filter(Boolean);
  const code = changed.filter((file) => !NO_RELEASE.some((prefix) => file.startsWith(prefix)));
  if (version === NOT_YET) {
    if (last !== null) {
      fail(`Version ${NOT_YET} is lower than the last release v${last.join(".")}.`);
    }
    console.log(`Version ${NOT_YET}: no release yet.`);
    return;
  }
  if (last !== null && compare(now, last) < 0) {
    fail(`Version ${version} is lower than the last release v${last.join(".")}.`);
  }
  if (last !== null && compare(now, last) === 0) {
    if (code.length > 0) {
      console.log(["These files change the release:", ...code.slice(0, 10)].join("\n  "));
      fail(
        "Set a new version in package.json: the patch number for a fix, the minor number for " +
          "a feature, the major number for a change that needs work from the person who runs " +
          'a site. Then add a "## X.Y.Z" section to changelog.md.',
      );
    }
    console.log(`No code changes. Version ${version} stays.`);
    return;
  }
  if (notes(version) === null) {
    fail(`changelog.md has no "## ${version}" section.`);
  }
  console.log(`This branch releases ${version} when it merges to main.`);
}

function release() {
  const version = current();
  parse(version);
  if (version === NOT_YET) {
    return;
  }
  const tag = spawnSync("git", [
    "-C",
    ROOT,
    "rev-parse",
    "-q",
    "--verify",
    `refs/tags/v${version}`,
  ]);
  if (tag.status === 0) {
    return;
  }
  if (notes(version) === null) {
    fail(`changelog.md has no "## ${version}" section.`);
  }
  console.log(version);
}

const [command, ...rest] = process.argv.slice(2);
if (command === "current") {
  console.log(current());
} else if (command === "check") {
  const flag = rest.indexOf("--base");
  check(flag === -1 ? "origin/main" : (rest[flag + 1] ?? fail("Give a ref after --base.")));
} else if (command === "release") {
  release();
} else if (command === "notes" && rest[0] !== undefined) {
  const text = notes(rest[0]);
  if (text === null) {
    fail(`changelog.md has no "## ${rest[0]}" section.`);
  }
  console.log(text);
} else {
  fail("Use: version.mjs current | check [--base REF] | release | notes VERSION");
}
