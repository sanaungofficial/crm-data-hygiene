import { describe, expect, it } from "vitest";
import { HubSpotApiError, createHubSpotClient } from "../src/hubspot/client.js";

describe("HubSpot client", () => {
  it("follows paging and retries a rate limit", async () => {
    const seen: string[] = [];
    let contactsCalls = 0;
    const fetchImpl: typeof fetch = async (input) => {
      const url = new URL(String(input));
      seen.push(`${url.pathname}?${url.searchParams.toString()}`);
      if (url.pathname.endsWith("/contacts")) {
        contactsCalls += 1;
        if (contactsCalls === 1) {
          return new Response(JSON.stringify({ message: "rate limit" }), {
            status: 429,
            headers: { "retry-after": "0", "content-type": "application/json" },
          });
        }
        const after = url.searchParams.get("after");
        if (!after) {
          return new Response(
            JSON.stringify({
              results: [
                {
                  id: "1",
                  updatedAt: "2026-01-01T00:00:00.000Z",
                  properties: {
                    firstname: "Jordan",
                    lastname: "Hale",
                    email: "jordan.hale@northline.co",
                    phone: "(415) 555-0101",
                    hs_additional_emails: "jordan@northline.co; extra@northline.co",
                  },
                },
              ],
              paging: { next: { after: "cursor-2" } },
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        return new Response(
          JSON.stringify({
            results: [{ id: "2", properties: { firstname: "Priya", lastname: "Shah", email: "priya.shah@pm.me" } }],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response(JSON.stringify({ results: [{ id: "9", properties: { name: "Northline", domain: "northline.co" } }] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    };

    const client = createHubSpotClient({
      token: "secret-token",
      fetchImpl,
      sleep: async () => undefined,
      pageSize: 1,
    });
    const contacts = await client.listContacts();
    const companies = await client.listCompanies();
    expect(contacts.map((contact) => contact.id)).toEqual(["1", "2"]);
    expect(contacts[0]?.additionalEmails).toEqual(["jordan@northline.co", "extra@northline.co"]);
    expect(companies[0]?.domain).toBe("northline.co");
    expect(seen.some((url) => url.includes("after=cursor-2"))).toBe(true);
    expect(seen.join("\n")).not.toContain("secret-token");
  });

  it("omits the token from an error", async () => {
    const fetchImpl: typeof fetch = async () =>
      new Response(JSON.stringify({ message: "bad token secret-token", correlationId: "abc" }), {
        status: 401,
        headers: { "content-type": "application/json" },
      });
    const client = createHubSpotClient({ token: "secret-token", fetchImpl });
    await expect(client.listCompanies()).rejects.toBeInstanceOf(HubSpotApiError);
    await expect(client.listCompanies()).rejects.toThrow(/\[redacted\]/);
  });
});
