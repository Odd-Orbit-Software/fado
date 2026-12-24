import type {
  AlbumSummary,
  AlbumView,
  PersonPhotoView,
  PhotoView,
} from "../features/albums/words.ts";
import beach from "./samples/beach.webp";
import boat from "./samples/boat.webp";
import dingle1 from "./samples/dingle-1.webp";
import dingle2 from "./samples/dingle-2.webp";
import dingle3 from "./samples/dingle-3.webp";
import door from "./samples/door.webp";
import picnic from "./samples/picnic.webp";
import pier from "./samples/pier.webp";
import shop from "./samples/shop.webp";
import tea from "./samples/tea.webp";

/** The sample photos are small, so the preview uses one file for the two sizes. */
const photo = (
  id: string,
  url: string,
  [width, height]: [number, number],
  caption: string | null,
  addedByName = "Máire McKinney",
  people: string[] = [],
): PhotoView => ({
  people,
  id,
  smallUrl: url,
  fullUrl: url,
  width,
  height,
  caption,
  addedByName,
  createdAt: "2026-12-28T15:10:00Z",
});

const DINGLE = [
  photo("f-wall", dingle1, [480, 480], "Aoife, Conor and Brigid on the harbour wall", undefined, [
    "p-aoife",
    "p-conor",
    "p-brigid",
  ]),
  photo(
    "f-picnic",
    picnic,
    [1000, 627],
    "The picnic at Slea Head. The car did not start afterwards.",
  ),
  photo("f-pier", pier, [609, 696], "Granny Peg and Nora on the pier", undefined, [
    "p-peg",
    "p-nora",
  ]),
  photo("f-boat", boat, [1000, 679], "Conor and Seán in the boat of Tom Daly", undefined, [
    "p-conor",
    "p-sean",
  ]),
  photo("f-cart", dingle2, [480, 480], null),
  photo("f-beach", beach, [1000, 519], "The race to the water at Ventry"),
  photo("f-shop", shop, [746, 1000], "Brigid and the dog that followed us all week"),
  photo("f-door", door, [543, 746], null),
  photo("f-tea", tea, [948, 762], "Grandad Mick and the big teapot", "Seán McKinney"),
  photo("f-table", dingle3, [480, 480], "The last evening"),
];

const PEG_90 = [
  photo("g-tea", tea, [948, 762], null, "Nora McKinney", ["p-peg"]),
  photo("g-door", door, [543, 746], null, "Nora McKinney"),
];

/** The albums of the sample family. The first is shared with guests. */
export const SAMPLE_ALBUMS: AlbumView[] = [
  {
    id: "a-dingle",
    name: "Summer in Dingle",
    date: "1978",
    createdByName: "Máire McKinney",
    coverPhotoId: null,
    share: null,
    photos: DINGLE,
  },
  {
    id: "a-farm",
    name: "The farm at Ballyferriter before the sale",
    date: "1969-08",
    createdByName: "Seán McKinney",
    coverPhotoId: "f-boat",
    share: {
      link: "https://mckinney.example/shared/Zk3vQ8sLw1nTq0aR7uYd2g",
      password: "lantern-otter-plum",
    },
    photos: [DINGLE[3], DINGLE[7], DINGLE[4], DINGLE[5], DINGLE[1]].filter(
      (one) => one !== undefined,
    ),
  },
  {
    id: "a-peg",
    name: "Old pictures for Peg’s 90th",
    date: null,
    createdByName: "Nora McKinney",
    coverPhotoId: null,
    share: null,
    photos: PEG_90,
  },
  {
    id: "a-empty",
    name: "Christmas in Dublin",
    date: "2026-12-25",
    createdByName: "Nora McKinney",
    coverPhotoId: null,
    share: null,
    photos: [],
  },
];

/** The list of albums that the page of the albums shows. */
export const SAMPLE_ALBUM_LIST: AlbumSummary[] = SAMPLE_ALBUMS.map((album) => {
  const cover = album.photos.find((one) => one.id === album.coverPhotoId);
  const first =
    cover === undefined ? album.photos : [cover, ...album.photos.filter((one) => one !== cover)];
  return {
    id: album.id,
    name: album.name,
    date: album.date,
    photoCount: album.photos.length,
    isShared: album.share !== null,
    createdByName: album.createdByName,
    photos: first.slice(0, 3),
  };
});

/** The photos of the sample albums that a person is in, the newest album first. */
export const samplePhotosOf = (personId: string): PersonPhotoView[] =>
  SAMPLE_ALBUMS.flatMap((album) =>
    album.photos
      .filter((one) => one.people?.includes(personId) === true)
      .map((one) => ({ ...one, to: `/photos/${album.id}/photo/${one.id}`, from: album.name })),
  );
