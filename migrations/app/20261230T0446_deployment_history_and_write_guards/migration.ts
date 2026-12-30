#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/3045ad0db7b18fb75e4c92be611ad3ceaf79ffb68eb141adeea1a4ddf0cffc6e/contract';
import startContract from '../../snapshots/3045ad0db7b18fb75e4c92be611ad3ceaf79ffb68eb141adeea1a4ddf0cffc6e/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/4a7575f4caf004fd547ab014c7ad6a8960b98f4eebf6c9d41096d4a15c9212b5/contract';
import endContract from '../../snapshots/4a7575f4caf004fd547ab014c7ad6a8960b98f4eebf6c9d41096d4a15c9212b5/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  fn,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';

const contract = contractFromJson<End>(endContract);
const { raw } = postgres({ contract });

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'DeploymentHistory',
        columns: [
          col('action', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('actorEmail', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('env', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('message', 'text', {
            notNull: true,
            default: lit(''),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('previousVersion', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('promptId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('seq', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('version', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'DeploymentHistory_env_check_f600d2c9',
            sql`"env" IN ('development', 'staging', 'production')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'RateWindow',
        columns: [
          col('bucket', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('count', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('expiresAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
        ],
        constraints: [primaryKey(['bucket'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'RegistryLock',
        columns: [col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } })],
        constraints: [primaryKey(['id'])],
      }),
      this.createIndex({
        schema: 'public',
        table: 'DeploymentHistory',
        index: 'DeploymentHistory_promptId_env_seq_idx_1caa0c36',
        columns: ['promptId', 'env', 'seq'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'DeploymentHistory',
        index: 'DeploymentHistory_promptId_idx_a2f13cad',
        columns: ['promptId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'DeploymentHistory',
        index: 'DeploymentHistory_promptId_seq_idx_b3f10344',
        columns: ['promptId', 'seq'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'RateWindow',
        index: 'RateWindow_expiresAt_idx_6b6b8c10',
        columns: ['expiresAt'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'DeploymentHistory',
        foreignKey: {
          name: 'DeploymentHistory_promptId_fkey',
          columns: ['promptId'],
          references: { schema: 'public', table: 'Prompt', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.dataTransform(contract, 'seed-write-lock', {
        run: () => raw.sql`INSERT INTO "RegistryLock" (id) VALUES ('admin') ON CONFLICT DO NOTHING`.affectedCount(),
      }),
      // A registry upgraded from the original schema may only have audit history.
      // Import observed changes in order, never infer a predecessor by version number.
      this.dataTransform(contract, 'import-recorded-deployments', {
        run: () => raw.sql`
          INSERT INTO "DeploymentHistory"
            (id, "promptId", env, version, "previousVersion", "actorEmail", action, message, "createdAt")
          SELECT a.id, p.id, d.env, v.version, prev.version, a."actorEmail", 'deploy', v.message, a."createdAt"
          FROM "AuditEvent" a JOIN "Prompt" p ON p.key = a."promptKey"
          JOIN "PromptDeployment" d ON d."promptId"=p.id AND d.env=a.after->>'env'
          JOIN "PromptVersion" v ON v."promptId"=p.id AND v.version::text=a.after->>'version'
          LEFT JOIN "PromptVersion" prev ON prev."promptId"=p.id AND prev.version::text=a.before->>'version'
            AND a.before->>'env'=d.env AND prev.version<>v.version
          WHERE a.action='prompt.deployed'
            AND a.after->>'version' IS DISTINCT FROM a.before->>'version'
          ORDER BY a."createdAt",a.id
          ON CONFLICT (id) DO NOTHING`.affectedCount(),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
