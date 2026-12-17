import { CommonModule } from "@angular/common";
import { Component, OnDestroy, OnInit } from "@angular/core";
import { BackendApiService } from "../services/backend-api.service";
import { RCWebSocketManagerService, WsTraceEvent } from "../services/rc-websocket-manager.service";
import { OperationCustomerEventCapturePanelComponent } from "./operation-customer-event-capture-panel.component";
import { OperationLookupPanelComponent } from "./operation-lookup-panel.component";
import { OperationSearchPanelComponent } from "./operation-search-panel.component";

type OperationTabId = "lookup" | "search" | "customer-event-capture";

interface OperationTabDefinition {
    id: OperationTabId;
    label: string;
}

@Component({
    selector: "app-operation-test-page",
    standalone: true,
    imports: [
        CommonModule,
        OperationLookupPanelComponent,
        OperationSearchPanelComponent,
        OperationCustomerEventCapturePanelComponent,
    ],
    template: `
        <div class="layout">
            <div class="page">
                <h2>Operation Test</h2>
                <p>
                    This page creates one browser websocket session. Login and bridge connect happen here in the parent;
                    each tab issues operation commands over that shared websocket and displays request/response results.
                </p>

                <div class="status-box">
                    <p><strong>Connection:</strong> {{ connectionStatus }}</p>
                    <button type="button" (click)="connect()" [disabled]="busy">Connect</button>
                    <button type="button" (click)="logout()" [disabled]="busy">Logout/Clear Token</button>
                </div>

                <div class="tab-list" role="tablist" aria-label="Operation tabs">
                    @for (tab of tabs; track tab.id) {
                        <button
                            type="button"
                            role="tab"
                            class="tab-button"
                            [class.active]="selectedTabId === tab.id"
                            [attr.aria-selected]="selectedTabId === tab.id"
                            (click)="selectTab(tab.id)">
                            {{ tab.label }}
                        </button>
                    }
                </div>

                @if (selectedTabId === "lookup") {
                    <app-operation-lookup-panel [timeoutMs]="timeoutMs" [disabled]="busy || !isConnected"></app-operation-lookup-panel>
                } @else if (selectedTabId === "search") {
                    <app-operation-search-panel [timeoutMs]="timeoutMs" [disabled]="busy || !isConnected"></app-operation-search-panel>
                } @else if (selectedTabId === "customer-event-capture") {
                    <app-operation-customer-event-capture-panel [timeoutMs]="timeoutMs" [disabled]="busy || !isConnected"></app-operation-customer-event-capture-panel>
                }

                @if (errorMessage) {
                    <p class="error">{{ errorMessage }}</p>
                }
                @if (wsErrorLog.length) {
                    <div class="ws-error-panel">
                        <div class="ws-error-header">
                            <strong>WebSocket diagnostics</strong>
                            <button type="button" (click)="clearWsErrors()">Clear diagnostics</button>
                        </div>
                        <pre class="ws-errors">{{ wsErrorText }}</pre>
                    </div>
                }
            </div>

            <section class="traffic-frame" aria-label="WebSocket traffic">
                <div class="traffic-header">
                    <h3>WebSocket Traffic</h3>
                    <button type="button" (click)="clearTrafficWindow()">Clear traffic</button>
                </div>
                <pre class="traffic-log">{{ trafficText || "No matching traffic yet. Connect and run an operation to see bridge.message frames." }}</pre>
            </section>
        </div>
    `,
    styles: [`
        :host {
            display: block;
            height: 100vh;
        }
        .layout {
            display: flex;
            gap: 1rem;
            height: 100%;
            padding: 1rem;
            box-sizing: border-box;
            align-items: stretch;
            flex-wrap: nowrap;
        }
        .page {
            display: grid;
            gap: 1rem;
            overflow: auto;
            min-height: 0;
            min-width: 0;
            flex: 1 1 auto;
        }
        .status-box {
            display: flex;
            align-items: center;
            gap: 0.75rem;
            margin-bottom: 0.25rem;
            flex-wrap: wrap;
        }
        .tab-list {
            display: flex;
            flex-wrap: wrap;
            gap: 0.5rem;
            border-bottom: 1px solid #d1d5db;
            padding-bottom: 0.5rem;
        }
        .tab-button {
            border: 1px solid #cbd5e1;
            border-radius: 0.375rem;
            background: #f8fafc;
            padding: 0.45rem 0.75rem;
            cursor: pointer;
        }
        .tab-button.active {
            background: #dbeafe;
            border-color: #60a5fa;
        }
        .error {
            color: #b91c1c;
            margin: 0;
        }
        .ws-error-panel {
            width: 100%;
            border: 1px solid #fecaca;
            background: #fef2f2;
            border-radius: 0.25rem;
            padding: 0.75rem;
            box-sizing: border-box;
        }
        .ws-error-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.75rem;
            margin-bottom: 0.5rem;
        }
        .ws-errors {
            margin: 0;
            white-space: pre-wrap;
            word-break: break-word;
            font-family: monospace;
            font-size: 0.85rem;
            max-height: 16rem;
            overflow: auto;
        }
        .traffic-frame {
            flex: 0 0 30rem;
            width: 30rem;
            border: 1px solid #0f172a;
            border-radius: 0.5rem;
            background: #020617;
            color: #e2e8f0;
            display: grid;
            grid-template-rows: auto minmax(0, 1fr);
            box-shadow: 0 10px 30px rgba(15, 23, 42, 0.35);
            min-height: 0;
            height: calc(100vh - 2rem);
        }
        .traffic-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 0.75rem;
            padding: 0.6rem 0.75rem;
            border-bottom: 1px solid #1e293b;
        }
        .traffic-header h3 {
            margin: 0;
            font-size: 0.95rem;
            color: #93c5fd;
        }
        .traffic-log {
            margin: 0;
            padding: 0.75rem;
            font-family: monospace;
            font-size: 0.8rem;
            white-space: pre-wrap;
            word-break: break-word;
            overflow: auto;
        }
    `],
})
export class OperationTestPageComponent implements OnInit, OnDestroy {
    public readonly tabs: OperationTabDefinition[] = [
        {
            id: "lookup",
            label: "Lookup",
        },
        {
            id: "search",
            label: "Search",
        },
        {
            id: "customer-event-capture",
            label: "Call Log",
        },
    ];

    public selectedTabId: OperationTabId = "lookup";
    public errorMessage: string = "";
    public busy: boolean = false;
    public connectionStatus: string = "Not connected";
    public isConnected: boolean = false;
    public wsErrorLog: string[] = [];

    public timeoutMs: number = 10000;
    private traceUnsubscribe: (() => void) | null = null;
    private readonly trafficLines: string[] = [];
    private readonly trafficTags: Set<string> = new Set([
        "auth.login",
        "auth.login.response",
        "bridge.connect",
        "bridge.connect.response",
        "bridge.message",
        "bridge.message.response",
        "socket.ping",
        "socket.pong",
    ]);

    public constructor(
        private readonly api: BackendApiService,
        private readonly wsManager: RCWebSocketManagerService,
    ) {}

    public get wsErrorText(): string {
        return this.wsErrorLog.join("\n\n---\n\n");
    }

    public get trafficText(): string {
        return this.trafficLines.join("\n");
    }

    public selectTab(tabId: OperationTabId): void {
        this.selectedTabId = tabId;
    }

    public clearWsErrors(): void {
        this.wsErrorLog.length = 0;
    }

    public async ngOnInit(): Promise<void> {
        this.traceUnsubscribe = this.wsManager.onTrace((event) => this.onTraceEvent(event));
        await this.connect();
    }

    public ngOnDestroy(): void {
        if (this.traceUnsubscribe) {
            this.traceUnsubscribe();
            this.traceUnsubscribe = null;
        }
    }

    public async connect(): Promise<void> {
        this.wsManager.disconnect();
        await this.establishWebSocket();
    }

    public clearTrafficWindow(): void {
        this.trafficLines.length = 0;
    }

    public async logout(): Promise<void> {
        this.busy = true;
        this.errorMessage = "";
        try {
            await this.api.logout();
            this.wsManager.disconnect();
            this.isConnected = false;
            this.connectionStatus = "Disconnected";
        } catch (error) {
            this.errorMessage = error instanceof Error ? error.message : "Logout failed";
        } finally {
            this.busy = false;
        }
    }

    private async establishWebSocket(): Promise<void> {
        this.busy = true;
        this.errorMessage = "";
        this.wsErrorLog.length = 0;
        this.isConnected = false;
        this.connectionStatus = "Connecting...";
        try {
            const [runtime, token] = await Promise.all([
                this.api.getRuntimeConfig(),
                this.api.getCurrentToken(),
            ]);
            if (!token.accessToken) {
                throw new Error("No OAuth access token available. Complete OAuth login first.");
            }
            this.timeoutMs = runtime.rcRequestTimeoutMs;
            await this.wsManager.ensureConnected({
                metadataUrl: runtime.rcGetBubbleWsUrl,
                accessToken: token.accessToken,
                timeoutMs: this.timeoutMs,
            });
            this.isConnected = true;
            this.connectionStatus = "Connected and bridge ready";
        } catch (error) {
            this.isConnected = false;
            this.connectionStatus = "Connection failed";
            this.errorMessage = error instanceof Error ? error.message : "Failed to connect websocket";
        } finally {
            this.busy = false;
        }
    }

    private onTraceEvent(event: WsTraceEvent): void {
        // Defer mutations so template bindings are not changed mid-check (avoids NG0100).
        setTimeout(() => this.appendTraceEvent(event), 0);
    }

    private appendTraceEvent(event: WsTraceEvent): void {
        const includeInTraffic =
            event.direction === "error" || this.trafficTags.has(event.tag);
        if (!includeInTraffic) {
            return;
        }

        if (event.direction === "error") {
            const timestamp = new Date(event.timestamp).toISOString();
            const serialisedFrame = JSON.stringify(event.frame, null, 2);
            const block = `[${timestamp}] ERROR ${event.tag}\n${serialisedFrame}`;
            this.wsErrorLog.push(block);
            if (this.wsErrorLog.length > 50) {
                this.wsErrorLog.splice(0, this.wsErrorLog.length - 50);
            }
        }

        const timestamp = new Date(event.timestamp).toISOString();
        const direction = event.direction.toUpperCase();
        const serialisedFrame = JSON.stringify(event.frame, null, 2);
        this.trafficLines.push(`[${timestamp}] ${direction} ${event.tag}\n${serialisedFrame}\n`);
        if (this.trafficLines.length > 200) {
            this.trafficLines.splice(0, this.trafficLines.length - 200);
        }
    }
}
