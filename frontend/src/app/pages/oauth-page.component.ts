import { CommonModule } from "@angular/common";
import { Component, OnDestroy, OnInit } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterLink } from "@angular/router";
import { BackendApiService } from "../services/backend-api.service";

@Component({
    selector: "app-oauth-page",
    standalone: true,
    imports: [CommonModule, FormsModule, RouterLink],
    template: `
        <h2>RedCactus Login</h2>
        <p>Start OAuth and operation test.</p>
        <label class="grid">
            API Base URL
            <input
                [(ngModel)]="apiBaseUrl"
                name="apiBaseUrl"
                placeholder="https://your-server:2468"
                (blur)="saveApiBaseUrl()"
            />
        </label>
        <p class="muted">Leave empty when frontend and backend are same-origin.</p>

        <div class="grid">
            <button type="button" (click)="startOauth()" [disabled]="startingOauth">Open OAuth login</button>
        </div>

        @if (errorMessage) {
            <p class="error">{{ errorMessage }}</p>
        }
        @if (infoMessage) {
            <p class="success">{{ infoMessage }}</p>
        }
        <p><a routerLink="/operation-test">Go to operation test page</a></p>
    `,
    styles: [`
        .grid { display: grid; gap: 0.75rem; max-width: 40rem; }
        label { display: grid; gap: 0.25rem; }
        input { padding: 0.5rem; }
        .error { color: #b91c1c; }
        .success { color: #166534; }
        .muted { color: #4b5563; }
    `],
})
export class OauthPageComponent implements OnInit, OnDestroy {
    public apiBaseUrl: string = "";
    public startingOauth: boolean = false;
    public errorMessage: string = "";
    public infoMessage: string = "";

    private readonly onMessage = (event: MessageEvent<unknown>): void => {
        if (event.origin !== window.location.origin) {
            return;
        }
        const payload = event.data as { type?: string } | undefined;
        if (payload?.type === "oauth-success") {
            this.infoMessage = "OAuth callback completed. Token is now available for operation tests.";
        }
    };

    public constructor(private readonly api: BackendApiService) {}

    public async ngOnInit(): Promise<void> {
        this.apiBaseUrl = this.api.getApiBaseUrl();
        window.addEventListener("message", this.onMessage);
    }

    public ngOnDestroy(): void {
        window.removeEventListener("message", this.onMessage);
    }

    public saveApiBaseUrl(): void {
        this.api.setApiBaseUrl(this.apiBaseUrl);
        this.infoMessage = this.apiBaseUrl
            ? "Saved API base URL override for this browser."
            : "Cleared API base URL override.";
    }

    public async startOauth(): Promise<void> {
        this.startingOauth = true;
        this.errorMessage = "";
        this.infoMessage = "";
        try {
            // Persist API base before OAuth so refreshes keep using the same backend.
            this.api.setApiBaseUrl(this.apiBaseUrl);
            const result = await this.api.startOauth();
            const popup = window.open(result.authorizeUrl, "_blank", "noopener,noreferrer");
            if (!popup) {
                this.errorMessage = "Popup was blocked. Allow popups and retry.";
            }
        } catch (error) {
            this.errorMessage = error instanceof Error ? error.message : "OAuth start failed";
        } finally {
            this.startingOauth = false;
        }
    }
}
