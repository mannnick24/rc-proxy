import "@telsis/console-message-patch";
import { AlarmHandler, getServiceLogger, ILoggingControl, LoggingControl } from "@telsis/base-service";
import { Config, RCProxyConfig } from "./config";
import { loadConfig, makeDbConnection } from "./serverUtils";
import { DummyTokenProvider } from "./services/TokenProvider";
import { TestOauthService } from "./services/TestOauthService";
import { createAdminServer } from "./http/createAdminServer";

const logControl: ILoggingControl = new LoggingControl();
logControl.initLogging(Config);
const serverLogger = getServiceLogger("msg.rcproxy");

startRCProxyServer(Config).catch(ex => {
    serverLogger.fatal("rc proxy service failed to start", ex);
    process.exit();
});

async function startRCProxyServer(rcProxyConfig: RCProxyConfig): Promise<void> {
    const alarmHandler = new AlarmHandler(rcProxyConfig, rcProxyConfig.alarmId);
    const dbConnection = await makeDbConnection(rcProxyConfig, alarmHandler, serverLogger);
    const loadedConfig = await loadConfig(rcProxyConfig, dbConnection, serverLogger);

    const tokenProvider = new DummyTokenProvider(loadedConfig.rcDummyToken);
    const testOauthService = new TestOauthService();

    const appServer = createAdminServer(loadedConfig, testOauthService, tokenProvider);
    appServer.setNotFoundHandler((request, reply) => {
        console.log("Not found:", request.url);
        return reply.status(404).send({ error: "Not found" });
    });

    appServer.listen({ port: loadedConfig.port }, (err, address) => {
        if (err) {
            serverLogger.fatal("Failed to start app server", err);
            process.exit(1);
        }
        serverLogger.info(`App server listening on ${address}`);
    });

    const shutdown = async (): Promise<void> => {
        await appServer.close();
        process.exit(0);
    };

    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
    logControl.printLoggingLevels();
}
