import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.ts";

describe("loadConfig", () => {
  it("uses the development defaults when no variable is set", () => {
    const config = loadConfig({});
    expect(config.env).toBe("development");
    expect(config.port).toBe(4310);
    expect(config.databaseUrl).toContain("127.0.0.1:54320");
  });

  it("names the variable that is not valid", () => {
    expect(() => loadConfig({ PORT: "not-a-number" })).toThrow(/PORT/);
  });

  it("names each variable that production needs", () => {
    expect(() => loadConfig({ NODE_ENV: "production" })).toThrow(
      /DATABASE_URL, SMTP_HOST, MAIL_FROM/,
    );
  });

  it("uses the mail catcher in development and requires TLS in production", () => {
    expect(loadConfig({}).smtp).toMatchObject({
      host: "127.0.0.1",
      port: 54325,
      requireTls: false,
    });
    const production = loadConfig({
      NODE_ENV: "production",
      DATABASE_URL: "postgres://app:secret@db:5432/app",
      SMTP_HOST: "smtp.example.com",
      MAIL_FROM: "Family <family@example.com>",
    });
    expect(production.smtp).toMatchObject({
      host: "smtp.example.com",
      port: 587,
      requireTls: true,
    });
  });

  it("removes the slash at the end of the public address", () => {
    expect(loadConfig({ PUBLIC_URL: "https://family.example/" }).publicUrl).toBe(
      "https://family.example",
    );
  });
});
