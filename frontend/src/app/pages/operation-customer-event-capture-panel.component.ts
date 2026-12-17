import { CommonModule } from "@angular/common";
import { ChangeDetectorRef, Component, Input } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RCWebSocketManagerService } from "../services/rc-websocket-manager.service";

interface LookupRelation {
    name: string;
    labels?: Record<string, string>;
    identifiers: {
        type: string;
        id: string;
    };
    source: string;
    source_label: string;
}

interface LookupSelectionItem {
    id: string;
    displayName: string;
    sourceLabel: string;
    hubspotPhone: string;
    relation: LookupRelation;
}

interface CLQListItem {
    id: string;
    subject: string;
    details: string;
    phoneNumber: string;
}

@Component({
    selector: "app-operation-customer-event-capture-panel",
    standalone: true,
    imports: [CommonModule, FormsModule],
    template: `
        <section class="panel">

            <div class="content-grid">
                <div class="left-column">
                    <div class="field-grid">
                        <label>
                            Phone Number
                            <input type="text" [(ngModel)]="phoneNumber" name="phoneNumber" [disabled]="busy || lookupBusy || disabled">
                        </label>
                    </div>

                    <button type="button" (click)="runLookup()" [disabled]="busy || lookupBusy || disabled || !phoneNumber.trim()">
                        {{ lookupBusy ? "Running..." : "Run lookup" }}
                    </button>

                    <h4>Lookup Results</h4>
                    @if (lookupResults.length) {
                        <ul class="selection-list">
                            @for (item of lookupResults; track item.id) {
                                <li class="selection-item">
                                    <label class="selection-option">
                                        <input
                                            type="radio"
                                            name="selectedLookupRelation"
                                            [value]="item.id"
                                            [checked]="selectedLookupId === item.id"
                                            [disabled]="busy || lookupBusy || disabled"
                                            (change)="selectLookup(item.id)"
                                        >
                                        <span>
                                            <strong>{{ item.displayName }}</strong>
                                            <small>{{ item.sourceLabel }}</small>
                                            <small>Phone: {{ item.hubspotPhone }}</small>
                                        </span>
                                    </label>
                                </li>
                            }
                        </ul>
                    } @else {
                        <p class="muted">Run lookup to select a customer relation.</p>
                    }

                    <label>
                        Call ID
                        <input type="text" [(ngModel)]="callId" name="callId" [disabled]="busy || disabled">
                    </label>
                    <label>
                        Subject
                        <input type="text" [(ngModel)]="subject" name="subject" [disabled]="busy || disabled">
                    </label>

                    <label>
                        Text
                        <textarea [(ngModel)]="text" name="text" rows="8" [disabled]="busy || disabled"></textarea>
                    </label>

                    <button type="button" (click)="runOperation()" [disabled]="busy || crmBusy || lookupBusy || disabled">
                        {{ busy ? "Running..." : "Save Call Log" }}
                    </button>
                </div>

                <aside class="events-column">
                    <div class="events-header">
                        <h4>Events</h4>
                        <div class="events-actions">
                            <button type="button" (click)="refreshEvents()" [disabled]="disabled || eventsBusy">
                                {{ eventsBusy ? "Refreshing..." : "Refresh" }}
                            </button>
                            <label class="events-filter-toggle">
                                <input
                                    type="checkbox"
                                    [(ngModel)]="filterEventsByPhone"
                                    [disabled]="disabled || eventsBusy"
                                >
                                <span>Filter</span>
                            </label>
                        </div>
                    </div>

                    @if (eventsErrorMessage) {
                        <p class="error">{{ eventsErrorMessage }}</p>
                    }

                    @if (displayedEvents.length) {
                        <ul class="events-list">
                            @for (event of displayedEvents; track event.id) {
                                <li class="events-item">
                                    <div class="event-row-actions">
                                        <button
                                            type="button"
                                            class="event-push-button"
                                            (click)="pushEventToCrm(event.id)"
                                            [disabled]="disabled || busy || crmBusy || lookupBusy || eventsBusy || !selectedLookupId"
                                            aria-label="Push event to CRM"
                                        >
                                            +
                                        </button>
                                        <button
                                            type="button"
                                            class="event-delete-button"
                                            (click)="deleteEvent(event.id)"
                                            [disabled]="disabled || eventsBusy || crmBusy"
                                            aria-label="Delete event"
                                        >
                                            x
                                        </button>
                                    </div>
                                    <strong>{{ event.subject }}</strong>
                                    <small>{{ event.details }}</small>
                                    <small class="event-id">ID: {{ event.id }}</small>
                                </li>
                            }
                        </ul>
                    } @else {
                        <p class="muted">No events loaded yet.</p>
                    }
                </aside>
            </div>

            @if (errorMessage) {
                <p class="error">{{ errorMessage }}</p>
            }

            <h4>Response</h4>
            <pre class="results">{{ resultsText || "No response yet." }}</pre>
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
        .field-grid {
            display: grid;
            gap: 0.75rem;
            grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
        }
        .content-grid {
            display: grid;
            grid-template-columns: minmax(0, 2fr) minmax(16rem, 1fr);
            gap: 1rem;
            align-items: start;
        }
        .left-column {
            display: grid;
            gap: 0.75rem;
        }
        label { display: grid; gap: 0.35rem; font-weight: 600; }
        input,
        textarea {
            width: 100%;
            font: inherit;
            font-weight: 400;
            border: 1px solid #cbd5e1;
            border-radius: 0.25rem;
            padding: 0.45rem 0.55rem;
            box-sizing: border-box;
        }
        textarea {
            font-family: monospace;
            min-height: 10rem;
        }
        button { justify-self: start; }
        .error { color: #b91c1c; margin: 0; }
        .muted { color: #475569; margin: 0; }
        .selection-list {
            margin: 0;
            padding: 0;
            list-style: none;
            display: grid;
            gap: 0.5rem;
        }
        .selection-item {
            border: 1px solid #d1d5db;
            border-radius: 0.35rem;
            background: #f8fafc;
            padding: 0.5rem 0.65rem;
        }
        .selection-option {
            display: grid;
            grid-template-columns: auto 1fr;
            align-items: start;
            gap: 0.5rem;
            font-weight: 500;
        }
        .selection-option small {
            display: block;
            color: #475569;
            margin-top: 0.1rem;
            font-weight: 400;
        }
        .events-column {
            border: 1px solid #d1d5db;
            border-radius: 0.35rem;
            background: #f8fafc;
            padding: 0.75rem;
            display: grid;
            gap: 0.6rem;
        }
        .events-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.75rem;
        }
        .events-actions {
            display: flex;
            align-items: center;
            gap: 0.45rem;
        }
        .events-filter-toggle {
            display: inline-flex;
            align-items: center;
            gap: 0.3rem;
            font-weight: 500;
            cursor: pointer;
        }
        .events-filter-toggle input {
            width: auto;
            margin: 0;
        }
        .events-header h4 {
            margin: 0;
        }
        .events-list {
            margin: 0;
            padding: 0;
            list-style: none;
            display: grid;
            gap: 0.5rem;
            max-height: 24rem;
            overflow: auto;
        }
        .events-item {
            border: 1px solid #d1d5db;
            border-radius: 0.35rem;
            background: #ffffff;
            padding: 2rem 0.55rem 0.45rem;
            display: grid;
            gap: 0.25rem;
            position: relative;
        }
        .event-row-actions {
            position: absolute;
            top: 0.35rem;
            right: 0.35rem;
            display: flex;
            align-items: center;
            gap: 0.3rem;
        }
        .event-push-button {
            min-width: 1.4rem;
            height: 1.4rem;
            border: 1px solid #22c55e;
            border-radius: 999px;
            background: #dcfce7;
            color: #166534;
            font-weight: 700;
            line-height: 1;
            padding: 0;
            cursor: pointer;
        }
        .event-delete-button {
            min-width: 1.4rem;
            height: 1.4rem;
            border: 1px solid #ef4444;
            border-radius: 999px;
            background: #fee2e2;
            color: #991b1b;
            font-weight: 700;
            line-height: 1;
            padding: 0;
            cursor: pointer;
        }
        .events-item small {
            color: #475569;
            word-break: break-word;
        }
        .event-id {
            font-size: 0.78rem;
            color: #64748b;
        }
        .results {
            margin: 0;
            min-height: 10rem;
            border: 1px solid #d1d5db;
            background: #f8fafc;
            border-radius: 0.25rem;
            padding: 0.75rem;
            overflow: auto;
        }
        @media (max-width: 980px) {
            .content-grid {
                grid-template-columns: 1fr;
            }
        }
    `],
})
  
export class OperationCustomerEventCapturePanelComponent {
    @Input({ required: true }) public timeoutMs: number = 10000;
    @Input() public disabled: boolean = false;
    public callId: string = "123123123123123";
    public phoneNumber: string = "07766904456";
    public subject: string = "notes for test";
    public text: string = "sdfsdfsdf";
    public lookupResults: LookupSelectionItem[] = [];
    public selectedLookupId: string = "";
    public resultsText: string = "";
    public errorMessage: string = "";
    public busy: boolean = false;
    public crmBusy: boolean = false;
    public lookupBusy: boolean = false;
    public events: CLQListItem[] = [];
    public eventsBusy: boolean = false;
    public eventsErrorMessage: string = "";
    public filterEventsByPhone: boolean = false;

    public constructor(
        private readonly wsManager: RCWebSocketManagerService,
        private readonly cdr: ChangeDetectorRef,
    ) {}

    public get displayedEvents(): CLQListItem[] {
        if (!this.filterEventsByPhone) {
            return this.events;
        }
        return this.events.filter((event) => event.phoneNumber === this.phoneNumber);
    }

    private formatDateUTC(date: Date): string {
        const pad = (n: number) => String(n).padStart(2, "0");
      
        return `${date.getUTCFullYear()}-${
          pad(date.getUTCMonth() + 1)
        }-${pad(date.getUTCDate())} ${
          pad(date.getUTCHours())
        }:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}Z`;
      }

    public async runLookup(): Promise<void> {
        this.lookupBusy = true;
        this.errorMessage = "";
        this.lookupResults = [];
        this.selectedLookupId = "";
        try {
            const response = await this.wsManager.executeOperation(
                "lookup",
                "lookup",
                { number: this.phoneNumber.trim() },
                this.timeoutMs,
            );
            this.lookupResults = extractLookupSelectionItems(response);
        } catch (error) {
            this.errorMessage = error instanceof Error ? error.message : "Lookup failed";
        } finally {
            this.lookupBusy = false;
            this.cdr.detectChanges();
        }
    }

    public selectLookup(id: string): void {
        this.selectedLookupId = id;
    }

    public async refreshEvents(): Promise<void> {
        this.eventsBusy = true;
        this.eventsErrorMessage = "";
        this.events = [];
        try {
            const response = await this.wsManager.listCLQItems();
            this.events = extractCLQItems(response);
        } catch (error) {
            this.eventsErrorMessage = error instanceof Error ? error.message : "Failed to load events";
        } finally {
            this.eventsBusy = false;
            this.cdr.detectChanges();
        }
    }

    public async searchEvents(): Promise<void> {
        this.eventsBusy = true;
        this.eventsErrorMessage = "";
        this.events = [];
        try {
            const response = await this.wsManager.searchCLQItem(this.phoneNumber.trim());
            this.events = extractCLQItems(response);
        } catch (error) {
            this.eventsErrorMessage = error instanceof Error ? error.message : "Failed to search events";
        } finally {
            this.eventsBusy = false;
            this.cdr.detectChanges();
        }
    }

    public async deleteEvent(id: string): Promise<void> {
        this.eventsBusy = true;
        this.eventsErrorMessage = "";
        try {
            await this.wsManager.deleteCLQItem(id);
            this.events = this.events.filter((event) => event.id !== id);
        } catch (error) {
            this.eventsErrorMessage = error instanceof Error ? error.message : "Failed to delete event";
        } finally {
            this.eventsBusy = false;
            this.cdr.detectChanges();
        }
    }

    public async runOperation(): Promise<void> {
        this.busy = true;
        this.errorMessage = "";
        this.resultsText = "";
        try {
           
            const response: any = await this.wsManager.createCLQItem(
                {
                call_id: this.callId,
                phone_number: this.phoneNumber,
                direction: "in",
                started_at: this.formatDateUTC(new Date()),
                answered_at: this.formatDateUTC(new Date()),
                source: "cc", //"source": "Third Party App",
                subject: this.subject,
                text: this.text,
            });
            /**
             * {
  "id": 2,
  "channel": "bridge",
  "cmd": "message",
  "payload": {
    "bridge_id": "1187db0a-d1db-45dd-8469-e9ebcb5b42e0",
    "channel": "call_logging_queue",
    "cmd": "add",
    "payload": {
      "id": "b65ed0f6-9ab9-453c-9022-0f94f4a8ebde"
    },
    "id": 26,
    "response_id": 3,
    "rate_limiter": {
      "limit": 60,
      "remaining": 59
    }
  }
}
             */
            this.resultsText = JSON.stringify(response, null, 2);
            const createdId = asString(response?.id);
            if (!createdId) {
                throw new Error("Call Log completed but no CLQ item id was returned.");
            }

        } catch (error) {
            this.errorMessage = error instanceof Error ? error.message : "Call Log failed";
            this.resultsText = this.errorMessage;
        } finally {
            this.busy = false;
            this.cdr.detectChanges();
        }
    }

    public async pushEventToCrm(itemId: string): Promise<void> {
        const selectedLookup = this.lookupResults.find((item) => item.id === this.selectedLookupId);
        if (!selectedLookup) {
            this.errorMessage = "Select a lookup result before pushing to CRM.";
            return;
        }
        if (!itemId) {
            this.errorMessage = "Event id is required to push to CRM.";
            return;
        }

        this.crmBusy = true;
        this.errorMessage = "";
        try {
            const pushResponse = await this.wsManager.pushToCrm(
                itemId,
                [selectedLookup.relation],
            );
            this.resultsText = [
                this.resultsText || `Pushing event id: ${itemId}`,
                JSON.stringify(pushResponse, null, 2),
            ].join("\n");
        } catch (error) {
            this.errorMessage = error instanceof Error ? error.message : "Push to CRM failed";
        } finally {
            this.crmBusy = false;
            this.cdr.detectChanges();
        }
    }
}

function extractLookupSelectionItems(response: unknown): LookupSelectionItem[] {
    const root = asRecord(response);
    const results = root?.["results"];
    if (!Array.isArray(results)) {
        return [];
    }

    return results.map((entry, index) => {
        const row = asRecord(entry);
        const params = asRecord(row?.["parameters"]);
        const sourceLabel = asString(row?.["source"]) || "Unknown";
        const relation = buildLookupRelation(params, sourceLabel);

        return {
            id: `${relation.identifiers.type}:${relation.identifiers.id}:${index}`,
            displayName: relation.name,
            sourceLabel: relation.source_label,
            hubspotPhone: asString(params?.["hubspot_phone"]) || "(empty)",
            relation,
        };
    }).filter((item) => item.relation.identifiers.id.length > 0);
}

function buildLookupRelation(
    params: Record<string, unknown> | null,
    sourceLabel: string,
): LookupRelation {
  //  const company = asString(params?.["hubspot_company"]);
    const name = asString(params?.["name"])
    //     || asString(params?.["hubspot_name"])
    //     || asString(params?.["hubspot_hs_full_name_or_email"])
    //     || asString(params?.["hubspot_email"])
    //     || "(unknown)";
    const type = asString(params?.["hubspot_type"]) || "contact";
    const id = asString(params?.["hubspot_contact_id"]);
    const source = sourceLabel.toLowerCase().includes("hubspot")
        ? "HubSpotConnector"
        : sourceLabel.replace(/\s+/g, "");
    const relationSourceLabel = sourceLabel.toLowerCase().includes("hubspot")
        ? "HubSpot"
        : sourceLabel;

    return {
       name,
        // labels: {
        //     Company: company || "(unknown)",
        // },
        identifiers: {
            type,
            id,
        },
        source,
        source_label: relationSourceLabel,
    };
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

function extractCLQItems(response: unknown): CLQListItem[] {
    const root = asRecord(response);
    const candidates = [
        response,
        root?.["results"],
        root?.["items"],
        root?.["data"],
        asRecord(root?.["payload"])?.["results"],
        asRecord(root?.["payload"])?.["items"],
        asRecord(root?.["payload"])?.["data"],
    ];

    const rows = candidates.find((candidate) => Array.isArray(candidate));
    if (!Array.isArray(rows)) {
        return [];
    }

    return rows.map((entry, index) => {
        const row = asRecord(entry);
        const id = asString(row?.["id"]) || asString(row?.["uuid"]) || `item-${index + 1}`;
        const subject = asString(row?.["subject"]);
        const phone = asString(row?.["phone_number"]) || asString(row?.["phone"]);
        const createdAt = asString(row?.["created_at"]) || asString(row?.["started_at"]);
        const details = [phone, createdAt].filter((value) => value.length > 0).join(" | ") || "No details";
        return {
            id,
            subject: subject || "(no subject)",
            details,
            phoneNumber: phone,
        };
    });
}
