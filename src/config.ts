import { IConfig, getEnv, IServiceConfig, applyBaseServiceDefaultConfig } from "@telsis/base-service";

export interface RCProxyConfig extends IConfig, IServiceConfig {
    port: number;
    rcGetBubbleWsUrl: string;
    rcRequestTimeoutMs: number;
    rcWsIdleTtlMs: number;
    rcWsHeartbeatIntervalMs: number;
    rcWsHeartbeatPayload: string;
    rcDummyToken: string;
    defaultOrgId: string;
    testOauthClientId: string;
    testOauthClientSecret: string;
    testOauthProviderEndpoint: string;
    testOauthState: string;
    testOauthScopeInfo: string;
    testOauthPrompt: string;
    testOauthRedirectUri: string;
}

export const Config: RCProxyConfig = {
    serviceName: "RCProxy",
    alarmId: 73,

    instanceId  : getEnv("ID", 0),
    port: Number(process.env.PORT) || 2468,
    rcGetBubbleWsUrl: getEnv("RC_BUBBLE_WS_URL", "ws://localhost:8080"),
    rcRequestTimeoutMs: getEnv("RC_REQUEST_TIMEOUT_MS", 10000),
    rcWsIdleTtlMs: getEnv("RC_WS_IDLE_TTL_MS", 300000),
    rcWsHeartbeatIntervalMs: getEnv("RC_WS_HEARTBEAT_INTERVAL_MS", 30000),
    rcWsHeartbeatPayload: getEnv("RC_WS_HEARTBEAT_PAYLOAD", "ping"),
    rcDummyToken: getEnv("RC_DUMMY_TOKEN", "dummy-token"),
    defaultOrgId: getEnv("RC_DEFAULT_ORG_ID", "test-org"),
    testOauthClientId: getEnv("TEST_OAUTH_CLIENT_ID", ""),
    testOauthClientSecret: getEnv("TEST_OAUTH_CLIENT_SECRET", ""),
    testOauthProviderEndpoint: getEnv("TEST_OAUTH_PROVIDER_ENDPOINT", ""),
    testOauthState: getEnv("TEST_OAUTH_STATE", ""),
    testOauthScopeInfo: getEnv("TEST_OAUTH_SCOPE_INFO", "openid profile"),
    testOauthPrompt: getEnv("TEST_OAUTH_PROMPT", "auto"),
    testOauthRedirectUri: getEnv("TEST_OAUTH_REDIRECT_URI", "https://nm-p1-1/rcp/oauth/callback"),

    ccDatabase: getEnv("DB", "ContactCentre"),
    ccDatabaseHost1: getEnv("DB_HOST_1", "cc.database-a.local"),
    ccDatabaseHost2: getEnv("DB_HOST_2", "cc.database-b.local"),
    ccDatabaseInsecureAuth: getEnv("DB_INSECURE_AUTH", true),
    ccDatabasePassword: getEnv("DB_PASSWORD", "CCProxy"),
    ccDatabaseUser: getEnv("DB_USER", "CCProxy"),
    contactCentreFailoverErrorCodes: getEnv("DB_FAILOVER_CODES",
        ["ECONNREFUSED", "ER_SERVER_SHUTDOWN"]),

    maximumJsonPayloadSize: "25mb",

    alarmsPort: getEnv("ALARM_PORT", 8859),
    alarmsIP: getEnv("ALARM_HOST", "localhost"),

    loggingLevels: getEnv("LOGGING_LEVELS", {
        "": getEnv("LOG_DETAIL", "debug"),
        "msg.cache": getEnv("LOG_DETAIL", "debug"),
    }),

    pm2: getEnv("PM2", true),
    pm2LogLevel: getEnv("LOG_DETAIL", "debug"),

    internalReqTimeoutMs: getEnv("INTERNAL_REQ_TIMEOUT_MS", 5000),
    longInternalReqTimeoutMs: getEnv("LONG_INTERNAL_REQ_TIMEOUT_MS", 10000),
};

applyBaseServiceDefaultConfig(Config);