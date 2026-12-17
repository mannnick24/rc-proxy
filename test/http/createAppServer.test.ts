import { createAdminServer } from "../../src/http/createAdminServer";
import { Config, RCProxyConfig } from "../../src/config";
import { TestOauthService } from "../../src/services/TestOauthService";
import { DummyTokenProvider } from "../../src/services/TokenProvider";

function createConfig(): RCProxyConfig {
    const config: RCProxyConfig = {
        ...Config,
        port: 2468,
        rcGetBubbleWsUrl: "https://example.invalid/ws",
        rcRequestTimeoutMs: 10000,
        testOauthClientId: "client-id",
        testOauthClientSecret: "client-secret",
        testOauthProviderEndpoint: "https://oauth.example.invalid",
        testOauthScopeInfo: "openid profile",
        testOauthPrompt: "auto",
        testOauthRedirectUri: "http://localhost:2468/oauth/callback",
    };
    return config;
}

describe("createAdminServer", () => {
    it("starts oauth and returns authorizeUrl", async () => {
        const app = createAdminServer(createConfig(), new TestOauthService(), new DummyTokenProvider("token"));

        const response = await app.inject({
            method: "POST",
            url: "/rcpadmin/oauth/start",
            payload: {
                clientId: "cid",
                clientSecret: "secret",
                providerendpoint: "https://provider.example.invalid",
                scopeInfo: "openid profile",
            },
        });

        expect(response.statusCode).toBe(200);
        const body = JSON.parse(response.body) as { state: string; authorizeUrl: string };
        expect(body.state).toBeTruthy();
        expect(body.authorizeUrl).toContain("/oauth/authorize?");
        expect(body.authorizeUrl).toContain("state=");

        await app.close();
    });

    it("returns current oauth token from dummy provider", async () => {
        const tokenProvider = new DummyTokenProvider("access-token", "refresh-token");
        const app = createAdminServer(createConfig(), new TestOauthService(), tokenProvider);

        const response = await app.inject({
            method: "GET",
            url: "/rcpadmin/oauth/token/current",
        });

        expect(response.statusCode).toBe(200);
        expect(JSON.parse(response.body)).toEqual({
            accessToken: "access-token",
            refreshToken: "refresh-token",
            hasAccessToken: true,
        });

        await app.close();
    });
});
