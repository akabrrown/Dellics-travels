import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@dellics/database';
import * as dotenv from 'dotenv';

dotenv.config({ override: true });

/**
 * Set of query parameters officially supported by Prisma for PostgreSQL connection strings.
 * Reference: https://www.prisma.io/docs/reference/database-reference/connection-urls
 */
export const PRISMA_SUPPORTED_PG_PARAMS = new Set([
  'schema',
  'sslmode',
  'sslcert',
  'sslidentity',
  'sslpassword',
  'sslaccept',
  'connection_limit',
  'pool_timeout',
  'connect_timeout',
  'socket_timeout',
  'pgbouncer',
]);

/**
 * Safely sanitizes and validates the database connection string.
 *
 * Rules:
 * 1. Strips leading/trailing whitespace and surrounding double or single quotes.
 * 2. If no DATABASE_URL is provided, returns undefined so Prisma uses its default datasource configuration.
 * 3. Inspects path segment (after @host/database) so '?' inside passwords does not break query detection.
 * 4. If query string ('?') already exists:
 *    - Connects parameters with '&' (never creates double '?').
 *    - If 'connect_timeout' is already specified, leaves the URL untouched.
 * 5. If no query string exists: connects with '?'.
 * 6. Only injects Prisma-supported parameters (e.g. connect_timeout=30).
 * 7. If unsure or if any exception occurs during inspection, returns the URL exactly as provided.
 */
export function sanitizeDatabaseUrl(rawUrl?: string): string | undefined {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return undefined;
  }

  const trimmed = rawUrl.trim().replace(/^["']|["']$/g, '');
  if (!trimmed) {
    return undefined;
  }

  // If unsure or not a postgres connection string, return untouched
  if (!trimmed.startsWith('postgresql://') && !trimmed.startsWith('postgres://')) {
    return trimmed;
  }

  try {
    const atIndex = trimmed.lastIndexOf('@');
    const pathStartIndex = trimmed.indexOf('/', atIndex >= 0 ? atIndex : 0);

    if (pathStartIndex === -1) {
      return trimmed;
    }

    const queryIndex = trimmed.indexOf('?', pathStartIndex);

    if (queryIndex !== -1) {
      const queryPart = trimmed.slice(queryIndex + 1);

      let result = trimmed;
      if (!/(?:^|[&?])connect_timeout=/i.test(queryPart)) {
        const sep = result.endsWith('?') || result.endsWith('&') ? '' : '&';
        result = `${result}${sep}connect_timeout=30`;
      }
      if (!/(?:^|[&?])pool_timeout=/i.test(queryPart)) {
        const sep = result.endsWith('?') || result.endsWith('&') ? '' : '&';
        result = `${result}${sep}pool_timeout=20`;
      }
      return result;
    }

    // No query string in path yet: append with '?'
    const sep = trimmed.endsWith('?') ? '' : '?';
    return `${trimmed}${sep}connect_timeout=30&pool_timeout=20`;
  } catch {
    // If unsure, don't modify DATABASE_URL at all — use the URL exactly as provided
    return trimmed;
  }
}

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor() {
    const dbUrl = sanitizeDatabaseUrl(process.env.DATABASE_URL);

    super({
      ...(dbUrl ? { datasources: { db: { url: dbUrl } } } : {}),
      log:
        process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
    });
  }

  async onModuleInit() {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        await this.$connect();
        console.log('[PrismaService] Connected to Supabase PostgreSQL successfully.');
        return;
      } catch (err) {
        if (attempt === 3) {
          console.warn(
            '[PrismaService] Deferred database connection warning after 3 attempts:',
            err instanceof Error ? err.message : err,
          );
        } else {
          await new Promise((r) => setTimeout(r, 1000 * attempt));
        }
      }
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
