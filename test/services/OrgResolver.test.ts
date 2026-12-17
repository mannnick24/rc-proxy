import { DummyTokenProvider } from "../../src/services/TokenProvider";

describe("DummyTokenProvider", () => {
    it("applies tokens from oauth callback", async () => {
        const tokenProvider = new DummyTokenProvider("initial-access");

        const applied = tokenProvider.applySuccessfulOauthSession({
            accessToken: "new-access",
            refreshToken: "new-refresh",
        });

        expect(applied).toBe(true);
        await expect(tokenProvider.getToken("org-1")).resolves.toBe("new-access");
        expect(tokenProvider.getRefreshToken()).toBe("new-refresh");
    });

    it("clears token values on logout", async () => {
        const tokenProvider = new DummyTokenProvider("initial-access", "initial-refresh");

        tokenProvider.clearTokens();

        await expect(tokenProvider.getToken("org-1")).resolves.toBe("");
        expect(tokenProvider.getRefreshToken()).toBeUndefined();
    });
});
