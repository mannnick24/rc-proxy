import { AlarmHandler, IConfig } from "@telsis/base-service";

export async function makeDbConnection(
    _config: IConfig,
    _alarmHandler: AlarmHandler,
    _logger: unknown,
): Promise<null> {
    return null;
}

export async function loadConfig<TConfig extends IConfig>(
    config: TConfig,
    _dbConnection: unknown,
    _logger: unknown,
): Promise<TConfig> {
    return config;
}
