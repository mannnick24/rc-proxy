import { randomBytes } from "crypto";
import fetch, { Response } from "node-fetch";

export interface TestOauthStartInput {
    clientId: string;
    clientSecret: string;
    providerEndpoint: string;
    scopeInfo: string;
    redirectUri: string;
    prompt: string;
}

export interface TestOauthSession {
    state: string;
    clientId: string;
    clientSecret: string;
    providerEndpoint: string;
    scopeInfo: string;
    redirectUri: string;
    prompt: string;
    accessToken?: string;
    refreshToken?: string;
    tokenType?: string;
    expiresIn?: number;
    createdAt: number;
    updatedAt: number;
}

interface TokenResponse {
    access_token?: string;
    refresh_token?: string;
    token_type?: string;
    expires_in?: number;
    [key: string]: unknown;
}

export class TestOauthService {
    private readonly sessionsByState: Map<string, TestOauthSession> = new Map<string, TestOauthSession>();

    public createAuthorizeUrl(input: TestOauthStartInput): { state: string; authorizeUrl: string } {
        const state = this.generateState();
        const normalizedProviderEndpoint = this.normalizeProviderEndpoint(input.providerEndpoint);

        const session: TestOauthSession = {
            state,
            clientId: input.clientId,
            clientSecret: input.clientSecret,
            providerEndpoint: normalizedProviderEndpoint,
            scopeInfo: input.scopeInfo,
            redirectUri: input.redirectUri,
            prompt: input.prompt,
            createdAt: Date.now(),
            updatedAt: Date.now(),
        };

        this.sessionsByState.set(state, session);

        const authorizeUrl = new URL(`${normalizedProviderEndpoint}/oauth/authorize`);
        authorizeUrl.searchParams.set("client_id", input.clientId);
        authorizeUrl.searchParams.set("state", state);
        authorizeUrl.searchParams.set("redirect_uri", input.redirectUri);
        authorizeUrl.searchParams.set("scope", input.scopeInfo);
        authorizeUrl.searchParams.set("response_type", "code");
        authorizeUrl.searchParams.set("prompt", input.prompt);

        return { state, authorizeUrl: authorizeUrl.toString() };
    }

    public async exchangeAuthorizationCode(state: string, code: string): Promise<TestOauthSession> {
        const session = this.sessionsByState.get(state);
        if (!session) {
            throw new Error("Unknown or expired OAuth state.");
        }

        const tokenUrl = `${session.providerEndpoint}/oauth/token`;
        const body: Record<string, string> = {
            client_id: session.clientId,
            client_secret: session.clientSecret,
            code,
            grant_type: "authorization_code",
        };

        if (session.refreshToken) {
            body.refresh_token = session.refreshToken;
        }

        const response = await fetch(tokenUrl, {
            method: "POST",
            headers: {
                "content-type": "application/json",
            },
            body: JSON.stringify(body),
        });

        const payload = await this.readJson(response);
        if (!response.ok) {
            throw new Error(`Token exchange failed (${response.status}): ${JSON.stringify(payload)}`);
        }

        session.accessToken = payload.access_token;
        session.refreshToken = payload.refresh_token ?? session.refreshToken;
        session.tokenType = payload.token_type;
        session.expiresIn = payload.expires_in;
        session.updatedAt = Date.now();
        this.sessionsByState.set(state, session);

        return session;
    }

    public getSession(state: string): TestOauthSession | undefined {
        return this.sessionsByState.get(state);
    }

    private normalizeProviderEndpoint(providerEndpoint: string): string {
        return providerEndpoint.trim().replace(/\/+$/, "");
    }

    private generateState(): string {
        return randomBytes(24).toString("hex");
    }

    private async readJson(response: Response): Promise<TokenResponse> {
        const text = await response.text();
        if (!text) {
            return {};
        }

        try {
            return JSON.parse(text) as TokenResponse;
        } catch {
            return { raw: text };
        }
    }
}
