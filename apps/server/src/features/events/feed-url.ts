/** The address of the family calendar of one member. A calendar program reads it with no sign-in. */
export const feedUrlFor = (publicUrl: string, token: string) =>
  `${publicUrl}/api/calendar/${token}.ics`;

/** Hides the secret part of the address of a family calendar, for the log of the server. */
export const hideFeedToken = (url: string) =>
  url.replace(/^(\/api\/calendar\/)[^/?]+/, "$1[secret]");
