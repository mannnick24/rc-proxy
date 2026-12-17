import { Injectable } from "@angular/core";

export interface OauthConfigResponse {
    clientId: string;
    clientSecret: string;
    providerendpoint: string;
    scopeInfo: string;
    prompt: string;
    redirectUri: string;
}

export interface RuntimeConfigResponse {
    rcGetBubbleWsUrl: string;
    rcRequestTimeoutMs: number;
    defaultOrgId: string;
}

export interface TokenResponse {
    accessToken: string;
    refreshToken?: string;
    hasAccessToken: boolean;
}

declare global {
    interface Window {
        __RC_PROXY_API_BASE_URL__?: string;
    }
}

@Injectable({ providedIn: "root" })
export class BackendApiService {
    private apiBaseUrl: string = this.resolveInitialApiBaseUrl();
    private readonly adminPathPrefix: string = "/rcpadmin";

    public getApiBaseUrl(): string {
        return this.apiBaseUrl;
    }

    public setApiBaseUrl(value: string): void {
        const normalised = normaliseBaseUrl(value);
        this.apiBaseUrl = normalised;
        if (normalised) {
            window.localStorage.setItem("rcProxy.apiBaseUrl", normalised);
            return;
        }
        window.localStorage.removeItem("rcProxy.apiBaseUrl");
    }

    public async getOauthConfig(): Promise<OauthConfigResponse> {
        return this.request<OauthConfigResponse>("/oauth/config");
    }

    public async startOauth(): Promise<{ state: string; authorizeUrl: string }> {
        return this.request<{ state: string; authorizeUrl: string }>("/oauth/start", {
            method: "POST",
        });
    }

    public async getCurrentToken(): Promise<TokenResponse> {
        return this.request<TokenResponse>("/oauth/token/current");
    }

    public async getRuntimeConfig(): Promise<RuntimeConfigResponse> {
        return this.request<RuntimeConfigResponse>("/runtime/config");
    }

    public async logout(): Promise<void> {
        await this.request<{ ok: boolean }>("/oauth/logout", { method: "POST" });
    }

    private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
        const headers = new Headers(init.headers);
        if (init.body !== undefined && !headers.has("content-type")) {
            headers.set("content-type", "application/json");
        }

        const response = await fetch(`${this.apiBaseUrl}${this.adminPathPrefix}${path}`, {
            ...init,
            headers,
            credentials: "include",
        });
        const payload = await parseResponseBody<T>(response);
        if (!response.ok) {
            throw new Error(payload.error || `Request failed for ${path}`);
        }
        return payload as T;
    }

    private resolveInitialApiBaseUrl(): string {
        const fromQuery = new URLSearchParams(window.location.search).get("apiBaseUrl");
        const fromStorage = window.localStorage.getItem("rcProxy.apiBaseUrl");
        const fromGlobal = window.__RC_PROXY_API_BASE_URL__;
        const byConvention = window.location.port === "4200"
            ? `${window.location.protocol}//${window.location.hostname}:2468`
            : "";
        const resolved =
            normaliseBaseUrl(fromQuery)
            || normaliseBaseUrl(fromStorage)
            || normaliseBaseUrl(fromGlobal)
            || byConvention;

        if (resolved) {
            window.localStorage.setItem("rcProxy.apiBaseUrl", resolved);
        }

        return resolved;
    }
}

function normaliseBaseUrl(value: string | null | undefined): string {
    if (!value) {
        return "";
    }
    const trimmed = value.trim();
    if (!trimmed) {
        return "";
    }
    return trimmed.replace(/\/+$/, "");
}

async function parseResponseBody<T>(response: Response): Promise<T & { error?: string }> {
    const contentType = response.headers.get("content-type") || "";
    const bodyText = await response.text();

    if (!bodyText) {
        return {} as T & { error?: string };
    }

    if (contentType.includes("application/json")) {
        try {
            return JSON.parse(bodyText) as T & { error?: string };
        } catch (_error) {
            throw new Error("Server returned invalid JSON.");
        }
    }

    if (!response.ok) {
        return { error: `HTTP ${response.status}: ${bodyText.slice(0, 160)}` } as T & { error?: string };
    }

    throw new Error(`Expected JSON response but got "${contentType || "unknown"}".`);
}
