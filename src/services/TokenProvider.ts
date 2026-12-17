export interface TokenProvider {
    getToken(orgId: string): Promise<string>;
}

/**
 * In-memory token holder for local / PoC use. The admin OAuth callback can
 * call {@link DummyTokenProvider.applySuccessfulOauthSession} so proxy
 * requests use the exchanged access token; refresh token is retained for
 * follow-up flows (e.g. token refresh) without persisting to disk.
 */
export class DummyTokenProvider implements TokenProvider {
    private accessToken: string;
    private refreshToken: string | undefined;

    public constructor(initialAccessToken: string, initialRefreshToken?: string) {
        this.accessToken = initialAccessToken;
        this.refreshToken = initialRefreshToken;
    }

    public async getToken(_orgId: string): Promise<string> {
        return this.accessToken;
    }

    public getAccessToken(): string {
        return this.accessToken;
    }

    /**
     * Updates credentials from a completed authorization-code exchange.
     * @returns true when the access token was applied.
     */
    public applySuccessfulOauthSession(session: {
        accessToken?: string;
        refreshToken?: string;
    }): boolean {
        if (!session.accessToken) {
            return false;
        }

        this.accessToken = session.accessToken;
        if (session.refreshToken !== undefined) {
            this.refreshToken = session.refreshToken;
        }

        return true;
    }

    public getRefreshToken(): string | undefined {
        return this.refreshToken;
    }

    public clearTokens(): void {
        this.accessToken = "";
        this.refreshToken = undefined;
    }
}
