import { z } from "zod";

// Zod can make its checks faster with code that it writes when the program runs.
// A page of the site does not let such code run (see the policy for a page in the server).
// With this setting, Zod does not try, so the browser has nothing to refuse.
// A browser must load this file before each file that makes a schema.
z.config({ jitless: true });
