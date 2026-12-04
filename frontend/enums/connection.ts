// SPDX-FileCopyrightText: Copyright (c) 2024-2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/** Connector kinds supported in the new-connection wizard. */
export enum ConnectionType {
	DATABRICKS = 'databricks',
	POSTGRESQL = 'postgresql',
	MYSQL = 'mysql',
	SNOWFLAKE = 'snowflake',
	HEAVYDB = 'heavydb',
	KYUUBI = 'kyuubi',
	TRINO = 'trino',
	CLICKHOUSE = 'clickhouse',
	BIGQUERY = 'bigquery',
}

export const connectionDisplayName: Record<ConnectionType, string> = {
	[ConnectionType.DATABRICKS]: 'Databricks',
	[ConnectionType.POSTGRESQL]: 'PostgreSQL',
	[ConnectionType.MYSQL]: 'MySQL',
	[ConnectionType.SNOWFLAKE]: 'Snowflake',
	[ConnectionType.HEAVYDB]: 'HeavyDB',
	[ConnectionType.KYUUBI]: 'Apache Kyuubi',
	[ConnectionType.TRINO]: 'Trino',
	[ConnectionType.CLICKHOUSE]: 'ClickHouse',
	[ConnectionType.BIGQUERY]: 'BigQuery',
};

export const isConnectionType = (value: string | null | undefined): value is ConnectionType =>
	typeof value === 'string' && (Object.values(ConnectionType) as string[]).includes(value);

export type ConnectionFieldKey =
	| 'host'
	| 'http_path'
	| 'port'
	| 'account'
	| 'warehouse'
	| 'user'
	| 'password'
	| 'private_key'
	| 'private_key_passphrase'
	| 'database'
	| 'protocol'
	| 'ssa_url'
	| 'truststore'
	| 'truststore_file'
	| 'truststore_password'
	| 'schema'
	| 'http_scheme'
	| 'sso_federation'
	| 'auth_mode'
	| 'credentials_json'
	| 'project'
	| 'datasets'
	| 'location'
	| 'table_allow_regex'
	| 'table_deny_regex';

export type ConnectionFieldOption = {
	value: string;
	/** Message key under `Settings.connections.options`, resolved where rendered. */
	labelKey: string;
};

export type ConnectionField = {
	key: ConnectionFieldKey;
	/** Message key under `Settings.connections.fields`, resolved where rendered. */
	labelKey: string;
	/** Message key under `Settings.connections.fields`, resolved where rendered. */
	placeholderKey?: string;
	/** Initial value used for new connections when the user has not changed it. */
	defaultValue?: string;
	/** Render this field as a select instead of a free-form text input. */
	options?: ConnectionFieldOption[];
	/** Only show and require this field when another field has this value. */
	visibleWhen?: { key: ConnectionFieldKey; value: string };
	secret?: boolean;
	/** Optional fields are not required to enable Test/Create. */
	optional?: boolean;
	/** Sent with the connection test only; stripped before the connection is created. */
	testOnly?: boolean;
	/** Rendered as a checkbox and sent as a boolean rather than a string. */
	boolean?: boolean;
	/** Rendered as a textarea. Needed for pasted PEM keys, which span many lines. */
	multiline?: boolean;
	/** Rendered as a file picker; the value is the file's base64-encoded bytes. */
	file?: boolean;
	/** `accept` attribute for a file field. */
	fileAccept?: string;
	/** Helper text shown under the field; a message key under `Settings.connections.fields`. */
	hintKey?: string;
};

/**
 * Fields where supplying any one satisfies the requirement, so none of them can
 * be marked required on its own.
 *
 * Snowflake accounts that enforce MFA reject password sign-in for person users
 * and forbid passwords on service users, leaving a key pair as the only usable
 * credential. Accounts without that enforcement still take a password, so the
 * form has to accept either.
 */
export const CONNECTION_EITHER_FIELDS: Partial<Record<ConnectionType, ConnectionFieldKey[]>> = {
	[ConnectionType.SNOWFLAKE]: ['password', 'private_key'],
};

/**
 * Form fields rendered per connector type. `database` is the connection identity.
 *
 * Labels, placeholders and hints are message keys rather than English text, so
 * the wizard renders them in the active language. Each connector gets its own
 * keys where the same field is worded differently (for example Databricks'
 * "Server Hostname" and "Catalog").
 */
export const CONNECTION_FIELDS: Record<ConnectionType, ConnectionField[]> = {
	[ConnectionType.DATABRICKS]: [
		{
			key: 'host',
			labelKey: 'fields.databricksHost.label',
			placeholderKey: 'fields.databricksHost.placeholder',
		},
		{
			key: 'http_path',
			labelKey: 'fields.databricksHttpPath.label',
			placeholderKey: 'fields.databricksHttpPath.placeholder',
		},
		{ key: 'password', labelKey: 'fields.databricksPassword.label', secret: true },
		{
			key: 'database',
			labelKey: 'fields.databricksCatalog.label',
			placeholderKey: 'fields.databricksCatalog.placeholder',
		},
		{
			key: 'schema',
			labelKey: 'fields.databricksSchema.label',
			placeholderKey: 'fields.databricksSchema.placeholder',
			hintKey: 'fields.databricksSchema.hint',
			optional: true,
			testOnly: true,
		},
		{
			key: 'sso_federation',
			labelKey: 'fields.databricksSsoFederation.label',
			hintKey: 'fields.databricksSsoFederation.hint',
			optional: true,
			boolean: true,
		},
	],
	[ConnectionType.POSTGRESQL]: [
		{
			key: 'host',
			labelKey: 'fields.postgresHost.label',
			placeholderKey: 'fields.postgresHost.placeholder',
		},
		{
			key: 'port',
			labelKey: 'fields.postgresPort.label',
			placeholderKey: 'fields.postgresPort.placeholder',
		},
		{
			key: 'user',
			labelKey: 'fields.postgresUser.label',
			placeholderKey: 'fields.postgresUser.placeholder',
		},
		{ key: 'password', labelKey: 'fields.postgresPassword.label', secret: true },
		{
			key: 'database',
			labelKey: 'fields.postgresDatabase.label',
			placeholderKey: 'fields.postgresDatabase.placeholder',
		},
	],
	[ConnectionType.MYSQL]: [
		{
			key: 'host',
			labelKey: 'fields.mysqlHost.label',
			placeholderKey: 'fields.mysqlHost.placeholder',
		},
		{
			key: 'port',
			labelKey: 'fields.mysqlPort.label',
			placeholderKey: 'fields.mysqlPort.placeholder',
			optional: true,
		},
		{
			key: 'user',
			labelKey: 'fields.mysqlUser.label',
			placeholderKey: 'fields.mysqlUser.placeholder',
		},
		{ key: 'password', labelKey: 'fields.mysqlPassword.label', secret: true },
		{
			key: 'database',
			labelKey: 'fields.mysqlDatabase.label',
			placeholderKey: 'fields.mysqlDatabase.placeholder',
		},
	],
	[ConnectionType.SNOWFLAKE]: [
		{
			key: 'account',
			labelKey: 'fields.snowflakeAccount.label',
			placeholderKey: 'fields.snowflakeAccount.placeholder',
		},
		{
			key: 'warehouse',
			labelKey: 'fields.snowflakeWarehouse.label',
			placeholderKey: 'fields.snowflakeWarehouse.placeholder',
		},
		{ key: 'user', labelKey: 'fields.snowflakeUser.label' },
		{
			key: 'password',
			labelKey: 'fields.snowflakePassword.label',
			secret: true,
			optional: true,
			hintKey: 'fields.snowflakePassword.hint',
		},
		{
			key: 'private_key',
			labelKey: 'fields.snowflakePrivateKey.label',
			placeholderKey: 'fields.snowflakePrivateKey.placeholder',
			secret: true,
			optional: true,
			multiline: true,
			hintKey: 'fields.snowflakePrivateKey.hint',
		},
		{
			key: 'private_key_passphrase',
			labelKey: 'fields.snowflakePrivateKeyPassphrase.label',
			secret: true,
			optional: true,
			hintKey: 'fields.snowflakePrivateKeyPassphrase.hint',
		},
		{
			key: 'database',
			labelKey: 'fields.snowflakeDatabase.label',
			placeholderKey: 'fields.snowflakeDatabase.placeholder',
		},
	],
	[ConnectionType.HEAVYDB]: [
		{
			key: 'host',
			labelKey: 'fields.heavydbHost.label',
			placeholderKey: 'fields.heavydbHost.placeholder',
		},
		{
			key: 'port',
			labelKey: 'fields.heavydbPort.label',
			placeholderKey: 'fields.heavydbPort.placeholder',
			optional: true,
		},
		{
			key: 'user',
			labelKey: 'fields.heavydbUser.label',
			placeholderKey: 'fields.heavydbUser.placeholder',
		},
		{ key: 'password', labelKey: 'fields.heavydbPassword.label', secret: true },
		{
			key: 'database',
			labelKey: 'fields.heavydbDatabase.label',
			placeholderKey: 'fields.heavydbDatabase.placeholder',
		},
		{
			key: 'protocol',
			labelKey: 'fields.heavydbProtocol.label',
			placeholderKey: 'fields.heavydbProtocol.placeholder',
			optional: true,
		},
	],
	[ConnectionType.KYUUBI]: [
		{ key: 'host', labelKey: 'fields.kyuubiHost.label' },
		{ key: 'port', labelKey: 'fields.kyuubiPort.label', optional: true },
		{
			key: 'user',
			labelKey: 'fields.kyuubiUser.label',
			hintKey: 'fields.kyuubiUser.hint',
		},
		{
			key: 'password',
			labelKey: 'fields.kyuubiPassword.label',
			secret: true,
			hintKey: 'fields.kyuubiPassword.hint',
		},
		{
			key: 'ssa_url',
			labelKey: 'fields.kyuubiSsaUrl.label',
			optional: true,
			hintKey: 'fields.kyuubiSsaUrl.hint',
		},
		{ key: 'database', labelKey: 'fields.kyuubiCatalog.label' },
		{
			key: 'truststore_file',
			labelKey: 'fields.kyuubiTruststoreFile.label',
			file: true,
			fileAccept: '.jks,.keystore,.truststore',
			optional: true,
			hintKey: 'fields.kyuubiTruststoreFile.hint',
		},
		{
			key: 'truststore_password',
			labelKey: 'fields.kyuubiTruststorePassword.label',
			secret: true,
			optional: true,
		},
	],
	[ConnectionType.TRINO]: [
		{
			key: 'host',
			labelKey: 'fields.trinoHost.label',
			placeholderKey: 'fields.trinoHost.placeholder',
		},
		{
			key: 'port',
			labelKey: 'fields.trinoPort.label',
			placeholderKey: 'fields.trinoPort.placeholder',
			optional: true,
		},
		{
			key: 'user',
			labelKey: 'fields.trinoUser.label',
			placeholderKey: 'fields.trinoUser.placeholder',
			hintKey: 'fields.trinoUser.hint',
		},
		{
			key: 'password',
			labelKey: 'fields.trinoPassword.label',
			secret: true,
			optional: true,
			hintKey: 'fields.trinoPassword.hint',
		},
		{
			key: 'database',
			labelKey: 'fields.trinoCatalog.label',
			placeholderKey: 'fields.trinoCatalog.placeholder',
		},
		{
			key: 'schema',
			labelKey: 'fields.trinoSchema.label',
			placeholderKey: 'fields.trinoSchema.placeholder',
			hintKey: 'fields.trinoSchema.hint',
			optional: true,
		},
	],
	[ConnectionType.CLICKHOUSE]: [
		{
			key: 'host',
			labelKey: 'fields.clickhouseHost.label',
			placeholderKey: 'fields.clickhouseHost.placeholder',
			hintKey: 'fields.clickhouseHost.hint',
		},
		{
			key: 'port',
			labelKey: 'fields.clickhousePort.label',
			placeholderKey: 'fields.clickhousePort.placeholder',
			optional: true,
			hintKey: 'fields.clickhousePort.hint',
		},
		{
			key: 'user',
			labelKey: 'fields.clickhouseUser.label',
			placeholderKey: 'fields.clickhouseUser.placeholder',
			optional: true,
			hintKey: 'fields.clickhouseUser.hint',
		},
		{
			key: 'password',
			labelKey: 'fields.clickhousePassword.label',
			secret: true,
			optional: true,
		},
		{
			key: 'database',
			labelKey: 'fields.clickhouseDatabase.label',
			placeholderKey: 'fields.clickhouseDatabase.placeholder',
			hintKey: 'fields.clickhouseDatabase.hint',
		},
		{
			key: 'http_scheme',
			labelKey: 'fields.clickhouseHttpScheme.label',
			placeholderKey: 'fields.clickhouseHttpScheme.placeholder',
			optional: true,
			hintKey: 'fields.clickhouseHttpScheme.hint',
		},
	],
	[ConnectionType.BIGQUERY]: [
		{
			key: 'database',
			labelKey: 'fields.bigqueryConnectionName.label',
			placeholderKey: 'fields.bigqueryConnectionName.placeholder',
			hintKey: 'fields.bigqueryConnectionName.hint',
		},
		{
			key: 'project',
			labelKey: 'fields.bigqueryProject.label',
			placeholderKey: 'fields.bigqueryProject.placeholder',
			hintKey: 'fields.bigqueryProject.hint',
		},
		{
			key: 'auth_mode',
			labelKey: 'fields.bigqueryAuthMode.label',
			defaultValue: 'service_account',
			options: [
				{ value: 'service_account', labelKey: 'options.serviceAccount' },
				{ value: 'adc', labelKey: 'options.adc' },
			],
			hintKey: 'fields.bigqueryAuthMode.hint',
		},
		{
			key: 'credentials_json',
			labelKey: 'fields.bigqueryCredentialsJson.label',
			placeholderKey: 'fields.bigqueryCredentialsJson.placeholder',
			secret: true,
			multiline: true,
			visibleWhen: { key: 'auth_mode', value: 'service_account' },
			hintKey: 'fields.bigqueryCredentialsJson.hint',
		},
		{
			key: 'datasets',
			labelKey: 'fields.bigqueryDatasets.label',
			placeholderKey: 'fields.bigqueryDatasets.placeholder',
			multiline: true,
			hintKey: 'fields.bigqueryDatasets.hint',
		},
		{
			key: 'location',
			labelKey: 'fields.bigqueryLocation.label',
			placeholderKey: 'fields.bigqueryLocation.placeholder',
			optional: true,
			hintKey: 'fields.bigqueryLocation.hint',
		},
	],
};

/**
 * Fields offered for every connector, appended after the type-specific ones.
 *
 * Kept separate rather than copied into all eight lists: they are enforced
 * centrally at catalog extraction (`auto_ontology/catalog/table_filter.py`), so
 * every connector honours them identically and none may drift.
 */
export const COMMON_CONNECTION_FIELDS: ConnectionField[] = [
	{
		key: 'table_allow_regex',
		labelKey: 'fields.tableAllowRegex.label',
		placeholderKey: 'fields.tableAllowRegex.placeholder',
		optional: true,
		hintKey: 'fields.tableAllowRegex.hint',
	},
	{
		key: 'table_deny_regex',
		labelKey: 'fields.tableDenyRegex.label',
		placeholderKey: 'fields.tableDenyRegex.placeholder',
		optional: true,
		hintKey: 'fields.tableDenyRegex.hint',
	},
];

/** Form fields for a connector: its own, plus the ones shared by all of them. */
export const connectionFieldsFor = (type: ConnectionType): ConnectionField[] => [
	...CONNECTION_FIELDS[type],
	...COMMON_CONNECTION_FIELDS,
];

export const connectionFieldIsVisible = (
	type: ConnectionType,
	field: ConnectionField,
	values: Partial<Record<ConnectionFieldKey, string>>,
): boolean =>
	field.visibleWhen == null ||
	(values[field.visibleWhen.key] ??
		CONNECTION_FIELDS[type].find((candidate) => candidate.key === field.visibleWhen?.key)
			?.defaultValue ??
		'') === field.visibleWhen.value;
