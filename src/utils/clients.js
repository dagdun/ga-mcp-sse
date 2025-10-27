import { createRequire } from 'node:module';
import { v1beta as adminV1Beta, v1alpha as adminV1Alpha } from '@google-analytics/admin';
import { v1beta as dataV1Beta } from '@google-analytics/data';

const ANALYTICS_SCOPE = 'https://www.googleapis.com/auth/analytics.readonly';
const require = createRequire(import.meta.url);
const { version: packageVersion = '0.0.0' } = require('../../package.json');

const baseClientOptions = {
  libName: 'analytics-mcp-node',
  libVersion: packageVersion,
  scopes: [ANALYTICS_SCOPE],
};

let adminClient;
let adminAlphaClient;
let dataClient;

export function getAdminClient() {
  if (!adminClient) {
    adminClient = new adminV1Beta.AnalyticsAdminServiceClient(baseClientOptions);
  }
  return adminClient;
}

export function getAdminAlphaClient() {
  if (!adminAlphaClient) {
    adminAlphaClient = new adminV1Alpha.AnalyticsAdminServiceClient(baseClientOptions);
  }
  return adminAlphaClient;
}

export function getDataClient() {
  if (!dataClient) {
    dataClient = new dataV1Beta.BetaAnalyticsDataClient(baseClientOptions);
  }
  return dataClient;
}

export function closeClients() {
  const closeIfPossible = (client) => {
    if (client && typeof client.close === 'function') {
      client.close().catch(() => {
        /* ignore shutdown errors */
      });
    }
  };
  closeIfPossible(adminClient);
  closeIfPossible(adminAlphaClient);
  closeIfPossible(dataClient);
}

export const clientsVersion = packageVersion;
