import { CommonModule } from "@angular/common";
import { ChangeDetectorRef, Component, Input } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RCWebSocketManagerService } from "../services/rc-websocket-manager.service";

@Component({
    selector: "app-operation-customer-event-list-panel",
    standalone: true,
    imports: [CommonModule, FormsModule],
    template: `
        <section class="panel">
            <header class="panel-header">
                <h3>Customer Event List</h3>
                <p>Retrieve a list of recent customer events.</p>
            </header>

            <div class="field-grid">
                <label>
                    Phone Number
                    <input type="text" [(ngModel)]="phoneNumber" name="phoneNumber" [disabled]="busy || disabled">
                </label>
                <label>
                    Limit
                    <input type="number" min="1" [(ngModel)]="limit" name="listLimit" [disabled]="busy || disabled">
                </label>
            </div>

            <button type="button" (click)="runOperation()" [disabled]="busy || disabled">
                {{ busy ? "Running..." : "Run customer event list" }}
            </button>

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
        .results {
            margin: 0;
            min-height: 10rem;
            border: 1px solid #d1d5db;
            background: #f8fafc;
            border-radius: 0.25rem;
            padding: 0.75rem;
            overflow: auto;
        }
    `],
})
export class OperationCustomerEventListPanelComponent {
    @Input({ required: true }) public timeoutMs: number = 10000;
    @Input() public disabled: boolean = false;
    public phoneNumber: string = "07766904456";
    public limit: number = 10;
    public resultsText: string = "";
    public errorMessage: string = "";
    public busy: boolean = false;

    public constructor(
        private readonly wsManager: RCWebSocketManagerService,
        private readonly cdr: ChangeDetectorRef,
    ) {}

    public async runOperation(): Promise<void> {
        this.busy = true;
        this.errorMessage = "";
        this.resultsText = "";
        try {
            const response = await this.wsManager.queryCLQItems(
                this.phoneNumber,
            );
            this.resultsText = JSON.stringify(response, null, 2);
        } catch (error) {
            this.errorMessage = error instanceof Error ? error.message : "Customer event list failed";
            this.resultsText = this.errorMessage;
        } finally {
            this.busy = false;
            this.cdr.detectChanges();
        }
    }
}
