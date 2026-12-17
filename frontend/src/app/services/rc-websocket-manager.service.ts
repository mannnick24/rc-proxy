import { Injectable, NgZone } from "@angular/core";

const RC_WS_AGENT = "cc";
const RC_WS_AGENT_VERSION = "0.0.1";

interface PendingRequest {
    resolve: (payload: unknown) => void;
    reject: (error: Error) => void;
    timeoutHandle: ReturnType<typeof setTimeout>;
    traceTag: string;
}

interface CommandResponse {
    id?: unknown;
    channel?: unknown;
    cmd?: unknown;
    response_id?: unknown;
    payload?: unknown;
    error?: string;
}

function asRecord(value: unknown): Record<string, unknown> | null {
    if (value && typeof value === "object" && !Array.isArray(value)) {
        return value as Record<string, unknown>;
    }
    return null;
}

/**
 * Matches pending `sendFrame` ids. Bridge `message` replies put `response_id` on the nested payload
 * (correlates to the outer frame id we sent).
 */
function extractResponseId(response: CommandResponse): number | null {
    if (response.response_id !== undefined && response.response_id !== null) {
        const n = Number(response.response_id);
        if (!Number.isNaN(n)) {
            return n;
        }
    }
    if (response.channel === "bridge" && response.cmd === "message") {
        const nested = asRecord(response.payload);
        const nestedRid = nested?.["response_id"];
        if (nested && nestedRid !== undefined && nestedRid !== null) {
            const n = Number(nestedRid);
            if (!Number.isNaN(n)) {
                return n;
            }
        }
    }
    return null;
}

function resolvePayloadForPending(response: CommandResponse, traceTag: string): unknown {
    if (traceTag !== "bridge.message") {
        return response.payload;
    }
    const nested = asRecord(response.payload);
    if (nested && "payload" in nested) {
        return nested["payload"];
    }
    return response.payload;
}

function extractProtocolError(response: CommandResponse, traceTag: string): string | undefined {
    if (typeof response.error === "string" && response.error.length > 0) {
        return response.error;
    }
    if (traceTag === "bridge.message") {
        const nested = asRecord(response.payload);
        const nestedErr = nested?.["error"];
        if (nested && typeof nestedErr === "string" && nestedErr.length > 0) {
            return nestedErr;
        }
    }
    return undefined;
}

export interface WsTraceEvent {
    direction: "out" | "in" | "error";
    tag: string;
    frame: unknown;
    timestamp: number;
}

@Injectable({ providedIn: "root" })
export class RCWebSocketManagerService {
    private socket: WebSocket | null = null;
    private readonly pendingRequests: Map<number, PendingRequest> = new Map();
    private readonly traceListeners: Set<(event: WsTraceEvent) => void> = new Set();
    private bridgeId: string | null = null;
    private messageCounter: number = 0;
    private closingIntentionally: boolean = false;

    public constructor(private readonly ngZone: NgZone) {}

    public isConnected(): boolean {
        return this.socket?.readyState === WebSocket.OPEN;
    }

    public disconnect(): void {
        if (this.socket) {
            this.closingIntentionally = true;
            this.socket.close();
            this.socket = null;
        }
        this.bridgeId = null;
        this.rejectAllPending(new Error("WebSocket closed"));
    }

    public onTrace(listener: (event: WsTraceEvent) => void): () => void {
        this.traceListeners.add(listener);
        return () => {
            this.traceListeners.delete(listener);
        };
    }

    public async ensureConnected(input: {
        metadataUrl: string;
        accessToken: string;
        timeoutMs: number;
    }): Promise<void> {
        if (this.isConnected() && this.bridgeId) {
            return;
        }
        this.disconnect();
        const wsUrl = await this.resolveWsUrl(input.metadataUrl, input.accessToken);
        await this.openSocket(wsUrl);
        await this.executeLogin(input.accessToken, input.timeoutMs);
        await this.executeBridgeConnect(input.timeoutMs);
    }

    public async executeOperation(
        channel: string,
        cmd: string,
        payload: unknown,
        timeoutMs: number,
    ): Promise<unknown> {
        if (!this.bridgeId) {
            throw new Error("Bridge is not connected");
        }
        // {
        //     "channel": "bridge",
        //     "cmd": "message",
        //     "id": 1,
        //     "response_id": null,
        //     "payload": {
        //       "bridge_id": "4e45e23b-6ec5-4121-953a-12ab4cf03ace",
        //       "channel": "lookup",
        //       "cmd": "lookup",
        //       "id": 1,
        //       "response_id": null,
        //       "payload": {
        //         "number": "07766904456"
        //       }
        //     }
        //   }
        const msgId = this.nextMessageId();
        return this.sendFrame({
            channel: "bridge",
            cmd: "message",
            id: msgId,
            payload: {
                bridge_id: this.bridgeId,
                channel,
                cmd,
                id: msgId,
                response_id: null,
                payload,
            },
        }, timeoutMs);
    }

    public async createCLQItem(
        payload: {
            call_id: string;
            phone_number: string;
            direction: string;
            started_at: string;
            answered_at: string;
            source: string;
            subject: string;
            text: string;
        }
    ): Promise<unknown> {
        if (!this.bridgeId) {
            throw new Error("Bridge is not connected");
        }
        return this.executeOperation("call_logging_queue", "add", payload, 10000);
    }

    public async pushToCrm(
        callLoggingQueueItemId: string,
        relations: unknown[]
    ): Promise<unknown> {
        if (!this.bridgeId) {
            throw new Error("Bridge is not connected");
        }
        const payload = {
            id: callLoggingQueueItemId,
            saveToCallHistory: false,
            relations: relations,
        };
        return this.executeOperation("call_logging_queue", "save", payload, 10000);
    }

    public async queryCLQItems(
        referenceId: string,
    ): Promise<unknown> {
        if (!this.bridgeId) {
            throw new Error("Bridge is not connected");
        }
        const payload = {
            type: "note",
            externalReference: {
                system: "hzc",
                id: referenceId,
            },
        };
        return this.executeOperation("call_logging_queue", "search_relation", payload, 10000);
    }

    public async listCLQItems(page_size = 10, page = 1): Promise<unknown> {
        const payload = {
                page_size, // 1 to 50
                page,
                "sorting": "desc"
          }
          return this.executeOperation("call_logging_queue", "get_queue_items", payload, 10000);
    }

    public async deleteCLQItem(itemId: string): Promise<unknown> {
        const payload = {
                "ids": [itemId]
          }
          return this.executeOperation("call_logging_queue", "delete", payload, 10000);
    }


    public async searchCLQItem(query: string): Promise<unknown> {
        const payload = {
                query
          }
          return this.executeOperation("call_logging_queue", "search_relation", payload, 10000);
    }

    private async executeLogin(accessToken: string, timeoutMs: number): Promise<void> {
        const result = await this.sendFrame({
            channel: "auth",
            cmd: "login",
            id: this.nextMessageId(),
            payload: {
                token: accessToken,
                agent: RC_WS_AGENT,
                agent_version: RC_WS_AGENT_VERSION,
            },
        }, timeoutMs);

        const response = result as { success?: boolean; payload?: { success?: boolean } } | null;
        if (response?.success !== true && response?.payload?.success !== true) {
            throw new Error("RC login failed");
        }
    }

    private async executeBridgeConnect(timeoutMs: number): Promise<void> {
        const result = await this.sendFrame({
            channel: "bridge",
            cmd: "connect",
            id: this.nextMessageId(),
            payload: {
                agent: "bubble",
            },
        }, timeoutMs);
        const response = result as {
            bridge_id?: string;
            success?: boolean;
            payload?: { bridge_id?: string; success?: boolean };
        } | null;
        const bridgeId = response?.bridge_id ?? response?.payload?.bridge_id;
        const success = response?.success === true || response?.payload?.success === true;
        if (!success || !bridgeId) {
            throw new Error("RC bridge connect failed");
        }
        this.bridgeId = bridgeId;
    }

    private async resolveWsUrl(metadataUrl: string, accessToken: string): Promise<string> {
        const response = await fetch(metadataUrl, {
            headers: {
                Authorization: `Bearer ${accessToken}`,
            },
        });
        if (!response.ok) {
            throw new Error(`Unable to fetch RC metadata (${response.status})`);
        }
        const metadata = await response.json() as { websocket?: { uri?: string } };
        const wsUrl = metadata.websocket?.uri;
        if (!wsUrl) {
            throw new Error("No websocket.uri in metadata");
        }
        return wsUrl;
    }

    private async openSocket(wsUrl: string): Promise<void> {
        await new Promise<void>((resolve, reject) => {
            const socket = new WebSocket(wsUrl);
            socket.onopen = () => {
                this.socket = socket;
                socket.onmessage = (event) => this.onMessage(event);
                socket.onerror = () => {
                    this.emitTrace({
                        direction: "error",
                        tag: "websocket.error",
                        frame: { message: "WebSocket error event (see browser DevTools Network tab for details)" },
                        timestamp: Date.now(),
                    });
                    this.rejectAllPending(new Error("WebSocket error"));
                };
                socket.onclose = () => {
                    const wasIntentional = this.closingIntentionally;
                    this.closingIntentionally = false;
                    if (!wasIntentional) {
                        this.emitTrace({
                            direction: "error",
                            tag: "websocket.closed",
                            frame: { message: "WebSocket connection closed unexpectedly" },
                            timestamp: Date.now(),
                        });
                    }
                    this.rejectAllPending(new Error("WebSocket closed"));
                    this.bridgeId = null;
                };
                resolve();
            };
            socket.onerror = () => reject(new Error("Failed to open websocket"));
        });
    }

    private async sendFrame(
        frame: { channel: "auth" | "bridge"; cmd: string; id: number; payload: unknown },
        timeoutMs: number,
    ): Promise<unknown> {
        if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
            throw new Error("WebSocket is not open");
        }
        const traceTag = `${frame.channel}.${frame.cmd}`;
        this.emitTrace({
            direction: "out",
            tag: traceTag,
            frame,
            timestamp: Date.now(),
        });

        return new Promise<unknown>((resolve, reject) => {
            const timeoutHandle = setTimeout(() => {
                this.pendingRequests.delete(frame.id);
                this.emitTrace({
                    direction: "error",
                    tag: `${traceTag}.timeout`,
                    frame: {
                        message: `No response within ${timeoutMs}ms`,
                        requestId: frame.id,
                        traceTag,
                    },
                    timestamp: Date.now(),
                });
                this.ngZone.run(() => reject(new Error(`Command timeout for id ${frame.id}`)));
            }, timeoutMs);
            this.pendingRequests.set(frame.id, { resolve, reject, timeoutHandle, traceTag });
            this.socket!.send(JSON.stringify(frame));
        });
    }

    private onMessage(event: MessageEvent<string>): void {
        let response: CommandResponse;
        try {
            response = JSON.parse(event.data) as CommandResponse;
        } catch (_error) {
            this.emitTrace({
                direction: "error",
                tag: "onMessage.parse",
                frame: {
                    message: "Incoming message is not valid JSON",
                    raw: typeof event.data === "string" ? event.data.slice(0, 500) : String(event.data),
                },
                timestamp: Date.now(),
            });
            return;
        }

        if (response.channel === "socket" && response.cmd === "ping") {
            this.emitTrace({
                direction: "in",
                tag: "socket.ping",
                frame: response,
                timestamp: Date.now(),
            });
            this.sendSocketPong(response.id);
            return;
        }

        const responseId = extractResponseId(response);
        if (responseId === null) {
            return;
        }
        const pendingRequest = this.pendingRequests.get(responseId);
        if (!pendingRequest) {
            this.emitTrace({
                direction: "error",
                tag: "onMessage.unknown_response_id",
                frame: {
                    message: "No pending request matched response_id",
                    response_id: responseId,
                    response,
                },
                timestamp: Date.now(),
            });
            return;
        }
        clearTimeout(pendingRequest.timeoutHandle);
        this.pendingRequests.delete(responseId);
        this.emitTrace({
            direction: "in",
            tag: `${pendingRequest.traceTag}.response`,
            frame: response,
            timestamp: Date.now(),
        });
        const protocolError = extractProtocolError(response, pendingRequest.traceTag);
        if (protocolError) {
            this.emitTrace({
                direction: "error",
                tag: `${pendingRequest.traceTag}.error`,
                frame: { message: protocolError, response },
                timestamp: Date.now(),
            });
            this.ngZone.run(() => pendingRequest.reject(new Error(protocolError)));
            return;
        }
        this.ngZone.run(() => pendingRequest.resolve(resolvePayloadForPending(response, pendingRequest.traceTag)));
    }

    private sendSocketPong(id: unknown): void {
        if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
            return;
        }
        const frame = {
            id,
            channel: "socket",
            cmd: "pong",
        };
        this.emitTrace({
            direction: "out",
            tag: "socket.pong",
            frame,
            timestamp: Date.now(),
        });
        this.socket.send(JSON.stringify(frame));
    }

    private nextMessageId(): number {
        this.messageCounter += 1;
        return this.messageCounter;
    }

    private rejectAllPending(error: Error): void {
        this.pendingRequests.forEach((pendingRequest, id) => {
            clearTimeout(pendingRequest.timeoutHandle);
            this.ngZone.run(() => pendingRequest.reject(error));
            this.pendingRequests.delete(id);
        });
    }

    private emitTrace(event: WsTraceEvent): void {
        this.ngZone.run(() => {
            this.traceListeners.forEach((listener) => listener(event));
        });
    }
}
