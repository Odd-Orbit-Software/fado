/**
 * The address of a recording. This is in its own file: the router of the stories uses it,
 * and the web app reads the types of that router with no server code.
 */
export const recordingUrlFor = (id: string) => `/api/media/recording/${id}`;
