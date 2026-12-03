import { describe, expect, it } from "vitest";
import { poolConfig } from "../server/db";

const AIVEN = "postgres://gouravmadhan:s3cret%40pw@personal-projects-gouravmadhan411.c.aivencloud.com:15554/defaultdb?sslmode=require";

describe("database connection config", () => {
  it("accepts an Aiven-style URL and handles TLS ourselves (sslmode removed from the string)", () => {
    const c = poolConfig({ DATABASE_URL: AIVEN } as any);
    expect(c.connectionString).not.toContain("sslmode");
    expect(c.connectionString).toContain("c.aivencloud.com:15554/defaultdb");
    expect(c.connectionString).toContain("gouravmadhan:s3cret%40pw"); // encoded password survives untouched
    expect(c.ssl).toEqual({ rejectUnauthorized: false });
  });
  it("verifies the certificate when the provider's CA is supplied", () => {
    const c = poolConfig({ DATABASE_URL: AIVEN, DATABASE_CA_CERT: "-----BEGIN CERTIFICATE-----\\nABC\\n-----END CERTIFICATE-----" } as any);
    expect(c.ssl).toMatchObject({ rejectUnauthorized: true });
    expect((c.ssl as any).ca).toContain("\nABC\n"); // literal \n from an env var becomes real newlines
  });
  it("works from separate host, port, database, user and password", () => {
    const c = poolConfig({ PGHOST: "personal-projects-gouravmadhan411.c.aivencloud.com", PGPORT: "15554", PGDATABASE: "defaultdb", PGUSER: "gouravmadhan", PGPASSWORD: "x" } as any);
    expect(c).toMatchObject({ host: "personal-projects-gouravmadhan411.c.aivencloud.com", port: 15554, database: "defaultdb", user: "gouravmadhan", ssl: { rejectUnauthorized: false } });
  });
  it("no TLS for a local database, and PGSSL=disable turns it off", () => {
    expect(poolConfig({ DATABASE_URL: "postgres://u:p@localhost:5432/x" } as any).ssl).toBe(false);
    expect(poolConfig({ DATABASE_URL: AIVEN, PGSSL: "disable" } as any).ssl).toBe(false);
  });
  it("fails clearly when nothing is configured", () => {
    expect(() => poolConfig({} as any)).toThrow(/DATABASE_URL/);
  });
});
