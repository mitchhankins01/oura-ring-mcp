# Oura MCP Server

[![npm version](https://img.shields.io/npm/v/oura-ring-mcp.svg)](https://www.npmjs.com/package/oura-ring-mcp)
[![MCP Registry](https://img.shields.io/badge/MCP-Registry-blue)](https://registry.modelcontextprotocol.io)
[![CI](https://github.com/mitchhankins01/oura-ring-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/mitchhankins01/oura-ring-mcp/actions/workflows/ci.yml)

An MCP server that connects your Oura Ring to Claude and other AI assistants. Get human-readable insights about your sleep, readiness, and activity—not just raw JSON.

## Features

<img src="docs/outputs/demo.gif" width="500" alt="Demo">

- **Smart formatting** - Durations in hours/minutes, scores with context ("85 - Optimal")
- **Sleep analysis** - Sleep stages, efficiency, HRV, and biometrics
- **Readiness tracking** - Recovery scores and contributor breakdown
- **Activity data** - Steps, calories, and intensity breakdown
- **Health metrics** - Heart rate, SpO2, stress, cardiovascular age
- **Smart analysis** - Anomaly detection, correlations, trend analysis
- **Tags support** - Compare metrics with/without conditions

[See example outputs](docs/outputs/EXAMPLES.md) — what Claude returns for sleep, readiness, weekly summaries, and smart analysis

## Quick Start

### 1. Install

```bash
npm install -g oura-ring-mcp
```

Or use directly with npx (no install needed):
```bash
npx oura-ring-mcp
```

### 2. Authenticate with Oura

> Oura retired personal access tokens in December 2025, so OAuth is now required.

**OAuth CLI flow**

1. Create an OAuth app at [cloud.ouraring.com/oauth/applications](https://cloud.ouraring.com/oauth/applications)
   - Set Redirect URI to `http://localhost:3000/callback`
   - Oura asks for Terms of Service and Privacy Policy URLs. For local-only use, any public page you control works; if you deploy remotely (below), this server serves `/terms` and `/privacy` for you.
2. Run the auth flow:
   ```bash
   export OURA_CLIENT_ID=your_client_id
   export OURA_CLIENT_SECRET=your_client_secret
   npx oura-ring-mcp auth
   ```
3. Credentials are saved to `~/.oura-mcp/credentials.json`

### 3. Configure Claude Desktop

Add to `claude_desktop_config.json`:

**With OAuth (after running `npx oura-ring-mcp auth`):**
```json
{
  "mcpServers": {
    "oura": {
      "command": "npx",
      "args": ["oura-ring-mcp"]
    }
  }
}
```

The server reads credentials from `~/.oura-mcp/credentials.json`. To enable automatic token refresh, add your OAuth credentials:

```json
{
  "mcpServers": {
    "oura": {
      "command": "npx",
      "args": ["oura-ring-mcp"],
      "env": {
        "OURA_CLIENT_ID": "your_client_id",
        "OURA_CLIENT_SECRET": "your_client_secret"
      }
    }
  }
}
```

Restart Claude Desktop. Requires Node >=18.

## What Can I Ask?

**Daily check-ins:**
- "How did I sleep last night?"
- "Am I recovered enough to work out today?"
- "What's my body telling me right now?"

**Patterns & trends:**
- "Do I sleep better on weekends?"
- "What time should I go to bed for optimal sleep?"
- "Is my HRV improving or declining?"

**Correlations & insights:**
- "Does alcohol affect my sleep quality?"
- "What predicts my best sleep nights?"
- "How does exercise timing affect my recovery?"

**Comparisons:**
- "Compare my sleep this week vs last week"
- "How do I sleep after meditation vs without?"
- "What changed when I started taking magnesium?"

**Anomalies:**
- "Are there any unusual readings in my data?"
- "Why was my readiness so low yesterday?"
- "Find days where my metrics were off"

## Available Tools

### Data Retrieval

| Tool | Description |
|------|-------------|
| `get_sleep` | Sleep data with stages, efficiency, HR, HRV |
| `get_daily_sleep` | Daily sleep scores with contributors |
| `get_readiness` | Readiness scores and recovery metrics |
| `get_activity` | Steps, calories, intensity breakdown |
| `get_workouts` | Workout sessions with type and intensity |
| `get_sessions` | Meditation and relaxation sessions |
| `get_heart_rate` | HR readings throughout the day |
| `get_stress` | Stress levels and recovery time |
| `get_spo2` | Blood oxygen and breathing disturbance |
| `get_tags` | User-created tags and notes |

### Smart Analysis

| Tool | Description |
|------|-------------|
| `detect_anomalies` | Find unusual readings using outlier detection |
| `analyze_sleep_quality` | Sleep analysis with trends, patterns, debt |
| `correlate_metrics` | Find correlations between health metrics |
| `compare_periods` | Compare this week vs last week |
| `compare_conditions` | Compare metrics with/without a tag |
| `best_sleep_conditions` | What predicts your good vs poor sleep |
| `analyze_hrv_trend` | HRV trend with rolling averages |

## Resources

| Resource | Description |
|----------|-------------|
| `oura://today` | Today's health summary |
| `oura://weekly-summary` | Last 7 days with averages |
| `oura://baseline` | Your 30-day averages and normal ranges |
| `oura://monthly-insights` | 30-day analysis with trends and anomalies |
| `oura://tag-summary` | Your tags and usage frequency |

## Prompts

| Prompt | Description |
|--------|-------------|
| `weekly-review` | Comprehensive weekly health review |
| `sleep-optimization` | Identify what leads to your best sleep |
| `recovery-check` | Should you train hard or rest today? |
| `compare-weeks` | This week vs last week comparison |
| `tag-analysis` | How a specific tag affects your health |

## Remote Deployment (Railway)

Deploy the MCP server for remote access (Claude.ai, and Claude Desktop/mobile via your connectors). The server proxies OAuth through Oura, so you authenticate with your own Oura account. Tokens are persisted on a volume and refreshed automatically, so the connection survives restarts and redeploys.

### 1. Deploy from your fork

Fork this repo, then in Railway: **New Project → Deploy from GitHub repo** (the included `Dockerfile` and `railway.json` are used). In the service's **Settings → Networking**, click **Generate Domain** and note the URL.

### 2. Add a Volume

Oura refresh tokens are single-use, so they must survive redeploys. In the service, add a **Volume** mounted at `/data`.

### 3. Create an Oura OAuth app

At [cloud.ouraring.com/oauth/applications](https://cloud.ouraring.com/oauth/applications):

| Field | Value |
|-------|-------|
| Redirect URI | `https://your-app.up.railway.app/oauth/callback` (must match exactly) |
| Terms of Service URL | `https://your-app.up.railway.app/terms` |
| Privacy Policy URL | `https://your-app.up.railway.app/privacy` |

The `/terms` and `/privacy` pages are built into the server (see `src/legal.ts`). They are plain-language templates, **not legal advice**: review them before relying on them. Note the **Client ID** and **Client Secret**.

> Oura limits new API apps to 10 users before approval is required, which is plenty for personal use. Gen3 and newer rings need an active Oura Membership for API access.

### 4. Set Environment Variables

| Variable | Description |
|----------|-------------|
| `OURA_CLIENT_ID` | From your Oura OAuth app |
| `OURA_CLIENT_SECRET` | From your Oura OAuth app |
| `OURA_MCP_DATA_DIR` | `/data` (the Volume mount path) |
| `LEGAL_OPERATOR_NAME` | Your name, shown on `/terms` and `/privacy` |
| `LEGAL_CONTACT_EMAIL` | Contact address shown on `/terms` and `/privacy` |
| `NODE_ENV` | `production` |
| `MCP_SECRET` | *(Optional)* Static bearer token for non-OAuth MCP clients. API calls still require you to have completed the OAuth flow once. |

Railway automatically sets `PORT` and `RAILWAY_PUBLIC_DOMAIN`. Redeploy after setting them and check `https://your-app.up.railway.app/health`.

### 5. Connect from Claude.ai

1. Go to Settings > Connectors > Add custom connector
2. Enter your server URL: `https://your-app.up.railway.app` (without `/mcp`)
3. Leave OAuth Client ID and Secret empty (dynamic registration handles it)
4. You'll be redirected to Oura to authorize access to your data

Connectors added in Claude.ai are available in Claude Desktop and the mobile apps through your account.

If the connector ever reports an authorization error (for example after you revoke access in Oura), remove and re-add it to re-authorize.

### Local Testing

```bash
# With Oura OAuth (full flow); use a temp dir for tokens
OURA_MCP_DATA_DIR=/tmp/oura-data OURA_CLIENT_ID=your_id OURA_CLIENT_SECRET=your_secret pnpm start:http

# Verify health endpoint and legal pages
curl http://localhost:3000/health
curl http://localhost:3000/privacy

# Check OAuth metadata (only available when OURA_CLIENT_ID is set)
curl http://localhost:3000/.well-known/oauth-authorization-server
```

## Contributing

See [CLAUDE.md](CLAUDE.md) for architecture details and development guidelines.

## License

MIT
