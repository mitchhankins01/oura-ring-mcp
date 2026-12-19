/**
 * Tests for remote-deployment persistence: file-backed MCP auth state,
 * Oura token refresh/rotation, client 401 retry, and legal pages.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { OuraMcpOAuthProvider } from "./mcp-oauth-provider.js";
import { OuraTokenManager } from "./oura-token-manager.js";
import { saveCredentials, loadCredentials } from "./store.js";
import { OuraClient } from "../client.js";
import { renderPrivacyPolicy, renderTermsOfService } from "../legal.js";
import type { OAuthClientInformationFull } from "@modelcontextprotocol/sdk/shared/auth.js";

vi.spyOn(console, "error").mockImplementation(() => {});
const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

let dir: string;
let prevDataDir: string | undefined;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "oura-mcp-test-"));
  prevDataDir = process.env.OURA_MCP_DATA_DIR;
  process.env.OURA_MCP_DATA_DIR = dir;
  mockFetch.mockReset();
});

afterEach(() => {
  if (prevDataDir === undefined) delete process.env.OURA_MCP_DATA_DIR;
  else process.env.OURA_MCP_DATA_DIR = prevDataDir;
  rmSync(dir, { recursive: true, force: true });
});

function makeProvider(stateFile: string) {
  return new OuraMcpOAuthProvider({
    baseUrl: new URL("https://example.com"),
    ouraClientId: "id",
    ouraClientSecret: "secret",
    stateFile,
  });
}

async function issueTokens(provider: OuraMcpOAuthProvider) {
  const store = provider.clientsStore;
  const client = (await store.registerClient!({
    redirect_uris: [new URL("https://claude.ai/callback")],
    client_name: "Test",
  } as Omit<OAuthClientInformationFull, "client_id" | "client_id_issued_at">)) as OAuthClientInformationFull;

  let ouraUrl = "";
  await provider.authorize(
    client,
    { codeChallenge: "c", redirectUri: "https://claude.ai/callback" },
    { redirect: (_s: number, u: string) => (ouraUrl = u) } as never
  );
  mockFetch.mockResolvedValueOnce({
    ok: true,
    json: async () => ({
      access_token: "oura-a",
      refresh_token: "oura-r",
      token_type: "bearer",
      expires_in: 86400,
    }),
  });
  const redirect = await provider.handleOuraCallback(
    "code",
    new URL(ouraUrl).searchParams.get("state")!
  );
  const code = new URL(redirect).searchParams.get("code")!;
  const tokens = await provider.exchangeAuthorizationCode(client, code);
  return { client, tokens };
}

describe("MCP auth state persistence", () => {
  it("survives a restart: client, access token and refresh token still work", async () => {
    const stateFile = join(dir, "mcp-state.json");
    const first = makeProvider(stateFile);
    const { client, tokens } = await issueTokens(first);

    const second = makeProvider(stateFile); // simulated restart
    expect(second.clientsStore.getClient(client.client_id)).toBeDefined();
    const info = await second.verifyAccessToken(tokens.access_token);
    expect(info.clientId).toBe(client.client_id);

    const rotated = await second.exchangeRefreshToken(
      client,
      tokens.refresh_token!
    );
    expect(rotated.access_token).not.toBe(tokens.access_token);

    // old refresh token is single-use, and the rotation is persisted too
    const third = makeProvider(stateFile);
    await expect(
      third.exchangeRefreshToken(client, tokens.refresh_token!)
    ).rejects.toThrow("Invalid refresh token");
    await expect(
      third.verifyAccessToken(rotated.access_token)
    ).resolves.toBeDefined();
  });

  it("stores tokens only as hashes", async () => {
    const stateFile = join(dir, "mcp-state.json");
    const { tokens } = await issueTokens(makeProvider(stateFile));
    const raw = readFileSync(stateFile, "utf-8");
    expect(raw).not.toContain(tokens.access_token);
    expect(raw).not.toContain(tokens.refresh_token!);
  });

  it("revocation is persisted", async () => {
    const stateFile = join(dir, "mcp-state.json");
    const p = makeProvider(stateFile);
    const { client, tokens } = await issueTokens(p);
    await p.revokeToken(client, { token: tokens.access_token });
    await expect(
      makeProvider(stateFile).verifyAccessToken(tokens.access_token)
    ).rejects.toThrow();
  });

  it("starts fresh when the state file is missing or corrupt", () => {
    expect(() => makeProvider(join(dir, "nope.json"))).not.toThrow();
  });

  it("does not write any file when no stateFile is configured", async () => {
    const p = new OuraMcpOAuthProvider({
      baseUrl: new URL("https://example.com"),
      ouraClientId: "id",
      ouraClientSecret: "secret",
    });
    await issueTokens(p);
    expect(existsSync(join(dir, "mcp-state.json"))).toBe(false);
  });
});

describe("OuraTokenManager", () => {
  const config = { clientId: "id", clientSecret: "s", redirectUri: "x" };

  it("returns null before the user has authorized", async () => {
    expect(await new OuraTokenManager(config).getAccessToken()).toBeNull();
  });

  it("returns the stored token while it is fresh", async () => {
    const m = new OuraTokenManager(config);
    await m.storeTokens("a1", "r1", 3600);
    expect(await m.getAccessToken()).toBe("a1");
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("refreshes an expired token and persists the rotated refresh token", async () => {
    await saveCredentials({
      access_token: "old",
      refresh_token: "r1",
      token_type: "bearer",
      expires_at: Date.now() - 1000,
    });
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        access_token: "new",
        refresh_token: "r2",
        token_type: "bearer",
        expires_in: 86400,
      }),
    });
    const token = await new OuraTokenManager(config).getAccessToken();
    expect(token).toBe("new");
    expect((await loadCredentials())?.refresh_token).toBe("r2");
  });

  it("de-duplicates concurrent refreshes (refresh tokens are single-use)", async () => {
    await saveCredentials({
      access_token: "old",
      refresh_token: "r1",
      token_type: "bearer",
      expires_at: Date.now() - 1000,
    });
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        access_token: "new",
        refresh_token: "r2",
        token_type: "bearer",
        expires_in: 86400,
      }),
    });
    const m = new OuraTokenManager(config);
    const results = await Promise.all([
      m.getAccessToken(),
      m.getAccessToken(),
      m.getAccessToken(),
    ]);
    expect(results).toEqual(["new", "new", "new"]);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("returns null (needs re-auth) when refresh fails", async () => {
    await saveCredentials({
      access_token: "old",
      refresh_token: "r1",
      token_type: "bearer",
      expires_at: Date.now() - 1000,
    });
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 400,
      text: async () => "invalid_grant",
    });
    expect(await new OuraTokenManager(config).getAccessToken()).toBeNull();
  });
});

describe("OuraClient token provider", () => {
  it("refreshes and retries once on 401", async () => {
    const client = new OuraClient({ accessToken: "static" });
    const provider = vi
      .fn()
      .mockResolvedValueOnce("stale")
      .mockResolvedValueOnce("fresh");
    client.setTokenProvider(provider);
    mockFetch
      .mockResolvedValueOnce({ ok: false, status: 401, statusText: "Unauthorized", text: async () => "" })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ data: [] }) });

    await client.getDailySleep("2026-12-01", "2026-12-02");

    expect(provider).toHaveBeenNthCalledWith(2, true);
    expect(mockFetch.mock.calls[0][1].headers.Authorization).toBe("Bearer stale");
    expect(mockFetch.mock.calls[1][1].headers.Authorization).toBe("Bearer fresh");
  });

  it("falls back to the static token when the provider has none", async () => {
    const client = new OuraClient({ accessToken: "static" });
    client.setTokenProvider(async () => null);
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ data: [] }) });
    await client.getDailySleep("2026-12-01", "2026-12-02");
    expect(mockFetch.mock.calls[0][1].headers.Authorization).toBe("Bearer static");
  });
});

describe("legal pages", () => {
  const opts = {
    operatorName: "Jane <Doe>",
    contactEmail: "jane@example.com",
    serviceUrl: "https://example.com",
  };

  it("renders both pages with operator + contact and escapes HTML", () => {
    for (const html of [renderPrivacyPolicy(opts), renderTermsOfService(opts)]) {
      expect(html).toContain("jane@example.com");
      expect(html).toContain("Jane &lt;Doe&gt;");
      expect(html).not.toContain("Jane <Doe>");
    }
  });

  it("states that health data is not stored", () => {
    expect(renderPrivacyPolicy(opts)).toContain("does not store your health data");
  });
});
