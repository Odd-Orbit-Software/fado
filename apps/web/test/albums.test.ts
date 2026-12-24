import { describe, expect, it } from "vitest";
import { isAlbumPath, openAlbumId } from "../src/features/albums/AlbumPages.tsx";
import { sharedTokenOf } from "../src/features/albums/GuestSite.tsx";
import { albumLine, altOf, countWords } from "../src/features/albums/words.ts";

describe("countWords", () => {
  it("counts the photos", () => {
    expect(countWords(0)).toBe("No photos yet");
    expect(countWords(1)).toBe("1 photo");
    expect(countWords(12)).toBe("12 photos");
  });
});

describe("albumLine", () => {
  it("gives the date, the number of photos and more", () => {
    expect(albumLine({ date: "1978", photoCount: 10 })).toBe("1978. 10 photos.");
    expect(albumLine({ date: "1969-08", photoCount: 1 }, ["Shared with guests"])).toBe(
      "August 1969. 1 photo. Shared with guests.",
    );
  });

  it("leaves out a date that is not known", () => {
    expect(albumLine({ date: null, photoCount: 0 })).toBe("No photos yet.");
  });
});

describe("altOf", () => {
  const photo = { id: "a", smallUrl: "", fullUrl: "", width: 3, height: 2, caption: null };

  it("uses the caption, or the place of the photo in the album", () => {
    expect(altOf({ ...photo, caption: "The pier" }, 4)).toBe("The pier");
    expect(altOf(photo, 4)).toBe("Photo 5");
  });
});

describe("the addresses of the albums", () => {
  it("knows the pages of the albums", () => {
    for (const path of [
      "/photos",
      "/photos/new",
      "/photos/a1",
      "/photos/a1/edit",
      "/photos/a1/share",
      "/photos/a1/photo/p1",
    ]) {
      expect(isAlbumPath(path)).toBe(true);
    }
    expect(isAlbumPath("/photos/a1/other")).toBe(false);
    expect(isAlbumPath("/photos/a1/photo")).toBe(false);
    expect(isAlbumPath("/tree")).toBe(false);
  });

  it("finds the album of an address", () => {
    expect(openAlbumId("/photos/a1/photo/p1")).toBe("a1");
    expect(openAlbumId("/photos/a1")).toBe("a1");
    expect(openAlbumId("/photos/new")).toBeNull();
    expect(openAlbumId("/photos")).toBeNull();
  });

  it("finds the token in the link of a guest", () => {
    expect(sharedTokenOf("/shared/Zk3vQ8sL")).toBe("Zk3vQ8sL");
    expect(sharedTokenOf("/shared/Zk3vQ8sL/photo/p1")).toBe("Zk3vQ8sL");
    expect(sharedTokenOf("/photos")).toBeNull();
  });
});
