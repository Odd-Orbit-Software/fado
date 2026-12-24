/** The server that holds the test database. The default is the development database server. */
const SERVER_URL = process.env.TEST_DATABASE_SERVER_URL ?? "postgres://app:app@127.0.0.1:54320";

export const TEST_DATABASE_NAME = "app_test";
export const ADMIN_DATABASE_URL = `${SERVER_URL}/postgres`;
export const TEST_DATABASE_URL = `${SERVER_URL}/${TEST_DATABASE_NAME}`;
