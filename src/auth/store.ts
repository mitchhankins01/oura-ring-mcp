/**
 * Token storage for OAuth credentials
 * Stores tokens in ~/.oura-mcp/credentials.json
 */

import { promises as fs } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/**
 * Directory for persisted auth state. Defaults to ~/.oura-mcp.
 * For remote deployments (e.g. Railway), set OURA_MCP_DATA_DIR to a mounted
 * volume path (e.g. /data) so tokens survive redeploys and restarts.
 */
export function getDataDir(): string {
  return process.env.OURA_MCP_DATA_DIR || join(homedir(), ".oura-mcp");
}

function getCredentialsFile(): string {
  return join(getDataDir(), "credentials.json");
}

export interface OuraCredentials {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_at: number; // Unix timestamp (ms)
}

/**
 * Ensure the config directory exists
 */
async function ensureConfigDir(): Promise<void> {
  await fs.mkdir(getDataDir(), { recursive: true });
}

/**
 * Load stored credentials
 * Returns null if no credentials exist or file is corrupted
 */
export async function loadCredentials(): Promise<OuraCredentials | null> {
  try {
    const data = await fs.readFile(getCredentialsFile(), "utf-8");
    const credentials = JSON.parse(data) as OuraCredentials;

    // Validate required fields
    if (!credentials.access_token || !credentials.refresh_token) {
      return null;
    }

    return credentials;
  } catch {
    // File doesn't exist or is invalid
    return null;
  }
}

/**
 * Save credentials to disk
 */
export async function saveCredentials(credentials: OuraCredentials): Promise<void> {
  await ensureConfigDir();
  // Write atomically (tmp + rename) so a crash mid-write can't corrupt the
  // only copy of a single-use refresh token.
  const file = getCredentialsFile();
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(credentials, null, 2), {
    mode: 0o600, // Read/write for owner only
  });
  await fs.rename(tmp, file);
}

/**
 * Delete stored credentials
 */
export async function clearCredentials(): Promise<void> {
  try {
    await fs.unlink(getCredentialsFile());
  } catch {
    // File doesn't exist, that's fine
  }
}

/**
 * Check if credentials are expired (or will expire within buffer period)
 */
export function isExpired(credentials: OuraCredentials, bufferMs = 60000): boolean {
  return Date.now() + bufferMs >= credentials.expires_at;
}

/**
 * Get the credentials file path (for display to user)
 */
export function getCredentialsPath(): string {
  return getCredentialsFile();
}
