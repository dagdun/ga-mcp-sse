import { z } from 'zod';
import {
  getAdminAlphaClient,
  getAdminClient,
} from '../utils/clients.js';
import {
  constructPropertyResourceName,
  formatJson,
  toPlainObject,
} from '../utils/helpers.js';

const propertyIdDescription =
  "Google Analytics property ID (number or 'properties/{number}')";
const propertyIdSchema = z
  .union([z.number().int().positive(), z.string().min(1)])
  .describe(propertyIdDescription)
  .optional();

export function registerAdminTools(server) {
  server.registerTool(
    'get_account_summaries',
    {
      title: 'Get account summaries',
      description:
        'Retrieves information about the Google Analytics accounts and properties the credentials can access.',
      outputSchema: {
        summaries: z.array(z.record(z.any())),
      },
    },
    async () => {
      const client = getAdminClient();
      const iterable = client.listAccountSummariesAsync({});
      const summaries = [];
      for await (const summary of iterable) {
        summaries.push(toPlainObject(summary));
      }

      return {
        content: [
          {
            type: 'text',
            text: formatJson(summaries),
          },
        ],
        structuredContent: {
          summaries,
        },
      };
    },
  );

  server.registerTool(
    'list_google_ads_links',
    {
      title: 'List Google Ads links',
      description:
        'Returns Google Ads account links configured for the specified property.',
      inputSchema: {
        property_id: propertyIdSchema,
      },
      outputSchema: {
        links: z.array(z.record(z.any())),
      },
    },
    async ({ property_id: propertyId }) => {
      const client = getAdminClient();
      const parent = constructPropertyResourceName(propertyId);

      const iterable = client.listGoogleAdsLinksAsync({ parent });
      const links = [];
      for await (const link of iterable) {
        links.push(toPlainObject(link));
      }

      return {
        content: [
          {
            type: 'text',
            text: formatJson(links),
          },
        ],
        structuredContent: { links },
      };
    },
  );

  server.registerTool(
    'get_property_details',
    {
      title: 'Get property details',
      description:
        'Returns metadata describing the specified Google Analytics property.',
      inputSchema: {
        property_id: propertyIdSchema,
      },
      outputSchema: {
        property: z.record(z.any()),
      },
    },
    async ({ property_id: propertyId }) => {
      const client = getAdminClient();
      const name = constructPropertyResourceName(propertyId);
      const [property] = await client.getProperty({ name });
      const plain = toPlainObject(property);

      return {
        content: [
          {
            type: 'text',
            text: formatJson(plain),
          },
        ],
        structuredContent: { property: plain },
      };
    },
  );

  server.registerTool(
    'list_property_annotations',
    {
      title: 'List property annotations',
      description:
        'Returns annotations configured on the specified property using the Admin API alpha surface.',
      inputSchema: {
        property_id: propertyIdSchema,
      },
      outputSchema: {
        annotations: z.array(z.record(z.any())),
      },
    },
    async ({ property_id: propertyId }) => {
      const client = getAdminAlphaClient();
      const parent = constructPropertyResourceName(propertyId);
      const request = { parent };
      const annotations = [];
      const iterable = client.listReportingDataAnnotationsAsync(request);
      for await (const annotation of iterable) {
        annotations.push(toPlainObject(annotation));
      }

      return {
        content: [
          {
            type: 'text',
            text: formatJson(annotations),
          },
        ],
        structuredContent: { annotations },
      };
    },
  );
}
