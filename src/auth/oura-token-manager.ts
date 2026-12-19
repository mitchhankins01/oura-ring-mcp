/**
 * Oura token manager for long-running (remote) deployments.
 *
 * Oura refresh tokens are single-use: every refresh returns a new refresh
 * token and invalidates the old one. So the new token MUST be persisted
 * before it is used, and concurrent refreshes must be de-duplicated
 * (two parallel refreshes with the same token would lock the account out).
 */
import {
  loadCredentials,
  saveCredentials,
  isExpired,
  type OuraCredentials,
} from "./store.js";
import { refreshAccessToken, type OAuthConfig } from "./oauth.js";

export class OuraTokenManager {
  private inflight: Promise<OuraCredentials | null> | null = null;

  constructor(private config: OAuthConfig) {}

  /** Persist tokens obtained from a fresh authorization-code exchange. */
  async storeTokens(
    accessToken: string,
    refreshToken: string,
    expiresInSeconds = 24 * 60 * 60
  ): Promise<void> {
    await saveCredentials({
      access_token: accessToken,
      refresh_token: refreshToken,
      token_type: "bearer",
      expires_at: Date.now() + expiresInSeconds * 1000,
    });
  }

  /**
   * Return a valid access token, refreshing (and persisting the rotated
   * refresh token) if needed. Returns null if the user hasn't authorized yet
   * or the refresh failed (re-authorization required).
   *
   * @param force Refresh even if the stored token looks unexpired
   *              (used after a 401 from the Oura API).
   */
  async getAccessToken(force = false): Promise<string | null> {
    const credentials = await loadCredentials();
    if (!credentials) return null;
    if (!force && !isExpired(credentials, 5 * 60 * 1000)) {
      return credentials.access_token;
    }

    if (!this.inflight) {
      this.inflight = this.refresh(credentials).finally(() => {
        this.inflight = null;
      });
    }
    const refreshed = await this.inflight;
    return refreshed?.access_token ?? null;
  }

  private async refresh(
    credentials: OuraCredentials
  ): Promise<OuraCredentials | null> {
    try {
      // refreshAccessToken() saves the rotated credentials itself.
      const refreshed = await refreshAccessToken(
        credentials.refresh_token,
        this.config
      );
      console.error("Oura access token refreshed");
      return refreshed;
    } catch (error) {
      console.error(
        `Oura token refresh failed (re-authorize the connector): ${
          error instanceof Error ? error.message : error
        }`
      );
      return null;
    }
  }
}
