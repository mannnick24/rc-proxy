import fastify, { FastifyInstance } from "fastify";
import cors from "fastify-cors";
import { collectDefaultMetrics, register } from "prom-client";
import { RCProxyConfig } from "../config";
import { DummyTokenProvider } from "../services/TokenProvider";
import { TestOauthService } from "../services/TestOauthService";

let metricsInitialised: boolean = false;
const ADMIN_ROUTE_PREFIX = "/rcpadmin";

export function createAdminServer(
    config: RCProxyConfig,
    testOauthService: TestOauthService,
    dummyTokenProvider: DummyTokenProvider,
): FastifyInstance {
    const app = fastify({
        logger: false,
    });
    app.register(cors, {
        origin: true,
        credentials: true,
    });

    if (!metricsInitialised) {
        collectDefaultMetrics();
        metricsInitialised = true;
    }

    app.get(`${ADMIN_ROUTE_PREFIX}/health`, async () => ({ status: "ok" }));

    app.get(`${ADMIN_ROUTE_PREFIX}/metrics`, async (_request, reply) => {
        reply.header("Content-Type", register.contentType);
        return register.metrics();
    });

    app.post(`${ADMIN_ROUTE_PREFIX}/oauth/start`, async (_request, reply) => {
        const clientId = config.testOauthClientId;
        const clientSecret = config.testOauthClientSecret;
        const providerEndpoint = config.testOauthProviderEndpoint;
        const scopeInfo = config.testOauthScopeInfo;
        if (!clientId || !clientSecret || !providerEndpoint) {
            return reply.code(400).send({ error: "Missing required OAuth config values." });
        }

        const { state, authorizeUrl } = testOauthService.createAuthorizeUrl({
            clientId,
            clientSecret,
            providerEndpoint,
            scopeInfo,
            redirectUri: config.testOauthRedirectUri,
            prompt: config.testOauthPrompt || "auto",
        });

        return reply.send({ state, authorizeUrl });
    });

    app.get(`${ADMIN_ROUTE_PREFIX}/oauth/callback`, async (request, reply) => {
        const query = request.query as Record<string, string | undefined>;
        const code = query.code;
        const state = query.state;

        if (!code || !state) {
            reply.type("text/html");
            return reply.code(400).send(renderCallbackError("Missing `code` or `state` query parameter."));
        }

        try {
            const session = await testOauthService.exchangeAuthorizationCode(state, code);
            const applied = dummyTokenProvider.applySuccessfulOauthSession({
                accessToken: session.accessToken,
                refreshToken: session.refreshToken,
            });

            reply.type("text/html");
            return reply.send(renderCallbackSuccess(session, applied, {
                state: config.testOauthState,
                clientId: config.testOauthClientId,
                providerEndpoint: config.testOauthProviderEndpoint,
            }));
        } catch (error) {
            reply.type("text/html");
            const message = error instanceof Error ? error.message : "Unknown token exchange error";
            return reply.code(500).send(renderCallbackError(message));
        }
    });

    app.get(`${ADMIN_ROUTE_PREFIX}/oauth/state`, async (request, reply) => {
        const query = request.query as Record<string, string | undefined>;
        const state = query.state;
        if (!state) {
            return reply.code(400).send({ error: "Missing `state` query parameter." });
        }

        const session = testOauthService.getSession(state);
        if (!session) {
            return reply.code(404).send({ error: "State not found." });
        }

        return reply.send({
            state: session.state,
            clientId: session.clientId,
            providerEndpoint: session.providerEndpoint,
            scopeInfo: session.scopeInfo,
            prompt: session.prompt,
            hasAccessToken: Boolean(session.accessToken),
            hasRefreshToken: Boolean(session.refreshToken),
            tokenType: session.tokenType,
            expiresIn: session.expiresIn,
            createdAt: session.createdAt,
            updatedAt: session.updatedAt,
        });
    });

    app.get(`${ADMIN_ROUTE_PREFIX}/oauth/config`, async (_request, reply) => {
        return reply.send({
            clientId: config.testOauthClientId || "",
            clientSecret: config.testOauthClientSecret || "",
            providerendpoint: config.testOauthProviderEndpoint || "",
            scopeInfo: config.testOauthScopeInfo || "",
            prompt: config.testOauthPrompt || "auto",
            redirectUri: config.testOauthRedirectUri || "",
        });
    });

    app.get(`${ADMIN_ROUTE_PREFIX}/runtime/config`, async (_request, reply) => {
        return reply.send({
            rcGetBubbleWsUrl: config.rcGetBubbleWsUrl,
            rcRequestTimeoutMs: config.rcRequestTimeoutMs,
            defaultOrgId: config.defaultOrgId,
        });
    });

    app.get(`${ADMIN_ROUTE_PREFIX}/oauth/token/current`, async (_request, reply) => {
        return reply.send({
            accessToken: dummyTokenProvider.getAccessToken(),
            refreshToken: dummyTokenProvider.getRefreshToken(),
            hasAccessToken: Boolean(dummyTokenProvider.getAccessToken()),
        });
    });

    app.post(`${ADMIN_ROUTE_PREFIX}/oauth/logout`, async (_request, reply) => {
        dummyTokenProvider.clearTokens();
        return reply.send({ ok: true });
    });

    return app;
}

function renderCallbackSuccess(
    session: {
        state: string;
        clientId: string;
        providerEndpoint: string;
        accessToken?: string;
        refreshToken?: string;
        tokenType?: string;
        expiresIn?: number;
    },
    appliedToProxy: boolean,
    defaults: {
        state: string;
        clientId: string;
        providerEndpoint: string;
    },
): string {
    const effectiveState = session.state || defaults.state || "unknown";
    const effectiveClientId = session.clientId || defaults.clientId || "unknown";
    const effectiveProviderEndpoint = session.providerEndpoint || defaults.providerEndpoint || "unknown";
    const accessToken = session.accessToken ? maskSecret(session.accessToken) : "not returned";
    const refreshToken = session.refreshToken ? maskSecret(session.refreshToken) : "not returned";
    const proxyNote = appliedToProxy
        ? "<p><strong>Proxy:</strong> Access and refresh tokens were stored in <code>DummyTokenProvider</code> "
            + "for use by the browser operation test page.</p>"
        : "<p><strong>Proxy:</strong> No access token in the token response, so <code>DummyTokenProvider</code> was not updated.</p>";

    return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>OAuth Callback Result</title></head>
<body>
  <h2>OAuth Callback Success</h2>
  ${proxyNote}
  <p>State: <code>${escapeHtml(effectiveState)}</code></p>
  <p>Client ID: <code>${escapeHtml(effectiveClientId)}</code></p>
  <p>Provider: <code>${escapeHtml(effectiveProviderEndpoint)}</code></p>
  <p>Access Token: <code>${escapeHtml(accessToken)}</code></p>
  <p>Refresh Token: <code>${escapeHtml(refreshToken)}</code></p>
  <p>Token Type: <code>${escapeHtml(session.tokenType || "unknown")}</code></p>
  <p>Expires In: <code>${escapeHtml(String(session.expiresIn ?? "unknown"))}</code></p>
  <script>
    if (window.opener && typeof window.opener.postMessage === "function") {
      window.opener.postMessage({ type: "oauth-success", state: "${escapeHtml(effectiveState)}" }, window.location.origin);
      setTimeout(function () { window.close(); }, 500);
    }
  </script>
  <p><a href="/" target="_self">Return to RC UI</a></p>
</body>
</html>`;
}

function renderCallbackError(message: string): string {
    return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>OAuth Callback Error</title></head>
<body>
  <h2>OAuth Callback Failed</h2>
  <p>${escapeHtml(message)}</p>
</body>
</html>`;
}

function maskSecret(value: string): string {
    if (value.length <= 8) {
        return "****";
    }

    return `${value.slice(0, 4)}...${value.slice(-4)}`;
}

function escapeHtml(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}
