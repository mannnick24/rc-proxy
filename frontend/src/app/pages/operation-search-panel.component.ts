import { CommonModule } from "@angular/common";
import { ChangeDetectorRef, Component, Input } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RCWebSocketManagerService } from "../services/rc-websocket-manager.service";

interface SearchDisplayResult {
    source: string;
    label: string;
    email: string;
}

@Component({
    selector: "app-operation-search-panel",
    standalone: true,
    imports: [CommonModule, FormsModule],
    template: `
        <section class="panel">
            <header class="panel-header">
                <p>Run free-text search.</p>
            </header>

            <label>
                Query
                <input type="text" [(ngModel)]="query" name="searchQuery" [disabled]="busy || disabled">
            </label>

            <button type="button" (click)="runOperation()" [disabled]="busy || disabled">
                {{ busy ? "Running..." : "Run search" }}
            </button>

            @if (errorMessage) {
                <p class="error">{{ errorMessage }}</p>
            }

            <h4>Search Results</h4>
            @if (searchResults.length) {
                <ul class="result-list">
                    @for (item of searchResults; track $index) {
                        <li class="result-item">
                            <p><strong>Source:</strong> {{ item.source }}</p>
                            <p><strong>Label:</strong> {{ item.label }}</p>
                            <p><strong>Email:</strong> {{ item.email }}</p>
                        </li>
                    }
                </ul>
            } @else {
                <p class="muted">No parsed search results yet.</p>
            }
        </section>
    `,
    styles: [`
        .panel {
            display: grid;
            gap: 0.75rem;
            width: 100%;
            border: 1px solid #d1d5db;
            border-radius: 0.5rem;
            padding: 1rem;
            background: #ffffff;
            box-sizing: border-box;
        }
        .panel-header h3 { margin: 0 0 0.35rem; }
        .panel-header p { margin: 0; color: #475569; }
        label { display: grid; gap: 0.35rem; font-weight: 600; }
        input {
            width: 100%;
            font: inherit;
            font-weight: 400;
            border: 1px solid #cbd5e1;
            border-radius: 0.25rem;
            padding: 0.45rem 0.55rem;
            box-sizing: border-box;
        }
        button { justify-self: start; }
        .error { color: #b91c1c; margin: 0; }
        .muted { color: #475569; margin: 0; }
        .result-list {
            margin: 0;
            padding-left: 1.25rem;
            display: grid;
            gap: 0.75rem;
        }
        .result-item {
            border: 1px solid #d1d5db;
            border-radius: 0.35rem;
            background: #f8fafc;
            padding: 0.6rem 0.75rem;
            list-style: decimal;
        }
        .result-item p {
            margin: 0.25rem 0;
        }
    `],
})
export class OperationSearchPanelComponent {
    @Input({ required: true }) public timeoutMs: number = 10000;
    @Input() public disabled: boolean = false;
    public query: string = "Maria";
    public searchResults: SearchDisplayResult[] = [];
    public errorMessage: string = "";
    public busy: boolean = false;

    public constructor(
        private readonly wsManager: RCWebSocketManagerService,
        private readonly cdr: ChangeDetectorRef,
    ) {}

    public async runOperation(): Promise<void> {
        this.busy = true;
        this.errorMessage = "";
        this.searchResults = [];
        try {
            const response = await this.wsManager.executeOperation(
                "search",
                "search",
                { query: this.query.trim() },
                this.timeoutMs,
            );
            this.searchResults = extractSearchDisplayResults(response);
        } catch (error) {
            this.errorMessage = error instanceof Error ? error.message : "Search failed";
        } finally {
            this.busy = false;
            this.cdr.detectChanges();
        }
    }
}

function extractSearchDisplayResults(response: unknown): SearchDisplayResult[] {
    const root = asRecord(response);
    const results = root?.["results"];
    if (!Array.isArray(results)) {
        return [];
    }

    return results.map((entry) => {
        const row = asRecord(entry);
        const contactItems = Array.isArray(row?.["contact_items"]) ? row["contact_items"] : [];
        const email = extractEmailFromContactItems(contactItems);
        return {
            source: asString(row?.["source"]) || "(unknown)",
            label: asString(row?.["label"]) || "(empty)",
            email: email || "(empty)",
        };
    });
}

function extractEmailFromContactItems(contactItems: unknown[]): string {
    for (const item of contactItems) {
        const record = asRecord(item);
        if (!record) {
            continue;
        }
        if (asString(record["type"]).toLowerCase() === "email" && asString(record["email"])) {
            return asString(record["email"]);
        }
    }
    return "";
}

function asRecord(value: unknown): Record<string, unknown> | null {
    if (value && typeof value === "object" && !Array.isArray(value)) {
        return value as Record<string, unknown>;
    }
    return null;
}

function asString(value: unknown): string {
    return typeof value === "string" ? value : "";
}
