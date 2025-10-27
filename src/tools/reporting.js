import { z } from 'zod';
import { getDataClient } from '../utils/clients.js';
import {
  camelizeKeys,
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

const dimensionsArraySchema = z.array(z.string().min(1)).min(1);
const metricsArraySchema = z.array(z.string().min(1)).min(1);

const _FILTER_NOTES = `
  Notes:
    The API applies the \`dimension_filter\` and \`metric_filter\`
    independently. As a result, some complex combinations of dimension and
    metric filters are not possible in a single report request.

    For example, you can't create a \`dimension_filter\` and \`metric_filter\`
    combination for the following condition:

    (
      (eventName = "page_view" AND eventCount > 100)
      OR
      (eventName = "join_group" AND eventCount < 50)
    )

    This isn't possible because there's no way to apply the condition
    "eventCount > 100" only to the data with eventName of "page_view", and
    the condition "eventCount < 50" only to the data with eventName of
    "join_group".

    More generally, you can't define a \`dimension_filter\` and \`metric_filter\`
    for:

    (
      ((dimension condition D1) AND (metric condition M1))
      OR
      ((dimension condition D2) AND (metric condition M2))
    )

    If you have complex conditions like this, either:

    a)  Run a single report that applies a subset of the conditions that
        the API supports as well as the data needed to perform filtering of the
        API response on the client side. For example, for the condition:
        (
          (eventName = "page_view" AND eventCount > 100)
          OR
          (eventName = "join_group" AND eventCount < 50)
        )
        You could run a report that filters only on:
        eventName one of "page_view" or "join_group"
        and include the eventCount metric, then filter the API response on the
        client side to apply the different metric filters for the different
        events.

    or

    b)  Run a separate report for each combination of dimension condition and
        metric condition. For the example above, you'd run one report for the
        combination of (D1 AND M1), and another report for the combination of
        (D2 AND M2).

    Try to run fewer reports (option a) if possible. However, if running
    fewer reports results in excessive quota usage for the API, use option
    b. More information on quota usage is at
    https://developers.google.com/analytics/blog/2023/data-api-quota-management.
  `;

function getDateRangesHints() {
  const rangeJan = { start_date: '2025-01-01', end_date: '2025-01-31', name: 'Jan2025' };
  const rangeFeb = { start_date: '2025-02-01', end_date: '2025-02-28', name: 'Feb2025' };
  const rangeLast2Days = { start_date: 'yesterday', end_date: 'today', name: 'YesterdayAndToday' };
  const rangePrev30 = { start_date: '30daysAgo', end_date: 'yesterday', name: 'Previous30Days' };

  return `Example date_range arguments:
      1. A single date range:

        [ ${formatJson(rangeJan)} ]

      2. A relative date range using 'yesterday' and 'today':
        [ ${formatJson(rangeLast2Days)} ]

      3. A relative date range using 'NdaysAgo' and 'today':
        [ ${formatJson(rangePrev30)}]

      4. Multiple date ranges:
        [ ${formatJson(rangeJan)}, ${formatJson(rangeFeb)} ]
    `;
}

function getMetricFilterHints() {
  const eventCountGt10Filter = {
    filter: {
      field_name: 'eventCount',
      numeric_filter: {
        operation: 'GREATER_THAN',
        value: { int64_value: 10 },
      },
    },
  };
  const notFilter = { not_expression: eventCountGt10Filter };
  const emptyFilter = {
    filter: {
      field_name: 'purchaseRevenue',
      empty_filter: {},
    },
  };
  const revenueBetweenFilter = {
    filter: {
      field_name: 'purchaseRevenue',
      between_filter: {
        from_value: { double_value: 10.0 },
        to_value: { double_value: 25.0 },
      },
    },
  };
  const andFilter = {
    and_group: {
      expressions: [eventCountGt10Filter, revenueBetweenFilter],
    },
  };
  const orFilter = {
    or_group: {
      expressions: [eventCountGt10Filter, revenueBetweenFilter],
    },
  };
  return `Example metric_filter arguments:
      1. A simple filter:
        ${formatJson(eventCountGt10Filter)}

      2. A NOT filter:
        ${formatJson(notFilter)}

      3. An empty value filter:
        ${formatJson(emptyFilter)}

      4. An AND group filter:
        ${formatJson(andFilter)}

      5. An OR group filter:
        ${formatJson(orFilter)}

    ${_FILTER_NOTES}
    `;
}

function getDimensionFilterHints() {
  const beginsWith = {
    filter: {
      field_name: 'eventName',
      string_filter: {
        match_type: 'BEGINS_WITH',
        value: 'add',
      },
    },
  };
  const notFilter = { not_expression: beginsWith };
  const emptyFilter = {
    filter: {
      field_name: 'source',
      empty_filter: {},
    },
  };
  const sourceMediumFilter = {
    filter: {
      field_name: 'sourceMedium',
      string_filter: {
        match_type: 'EXACT',
        value: 'google / organic',
      },
    },
  };
  const campaignOneOfFilter = {
    filter: {
      field_name: 'campaignName',
      in_list_filter: {
        values: ['spring_sale', 'summer_sale'],
      },
    },
  };
  const betweenFilter = {
    filter: {
      field_name: 'sessionDefaultChannelGroup',
      in_list_filter: {
        values: ['Direct', 'Organic Search', 'Paid Search'],
      },
    },
  };
  const andFilter = {
    and_group: {
      expressions: [sourceMediumFilter, campaignOneOfFilter],
    },
  };
  const orFilter = {
    or_group: {
      expressions: [sourceMediumFilter, campaignOneOfFilter],
    },
  };
  return `Example dimension_filter arguments:
      1. A simple filter:
        ${formatJson(beginsWith)}

      2. A NOT filter:
        ${formatJson(notFilter)}

      3. An empty value filter:
        ${formatJson(emptyFilter)}

      4. A list filter:
        ${formatJson(campaignOneOfFilter)}

      5. An AND group filter:
        ${formatJson(andFilter)}

      6. An OR group filter:
        ${formatJson(orFilter)}

    ${_FILTER_NOTES}
    `;
}

function getOrderBysHints() {
  const dimensionAlphaAscending = {
    dimension: {
      dimension_name: 'eventName',
      order_type: 'ALPHANUMERIC',
    },
    desc: false,
  };
  const dimensionAlphaDescCaseInsensitive = {
    dimension: {
      dimension_name: 'campaignName',
      order_type: 'CASE_INSENSITIVE_ALPHANUMERIC',
    },
    desc: true,
  };
  const dimensionNumericAscending = {
    dimension: {
      dimension_name: 'audienceId',
      order_type: 'NUMERIC',
    },
    desc: false,
  };
  const metricAscending = {
    metric: {
      metric_name: 'eventCount',
    },
    desc: false,
  };
  const metricDescending = {
    metric: {
      metric_name: 'eventValue',
    },
    desc: true,
  };

  return `Example order_bys arguments:

    1.  Order by ascending 'eventName':
        [ ${formatJson(dimensionAlphaAscending)} ]

    2.  Order by descending 'eventName', ignoring case:
        [ ${formatJson(dimensionAlphaDescCaseInsensitive)} ]

    3.  Order by ascending 'audienceId':
        [ ${formatJson(dimensionNumericAscending)} ]

    4.  Order by descending 'eventValue':
        [ ${formatJson(metricDescending)} ]

    5.  Order by ascending 'eventCount':
        [ ${formatJson(metricAscending)} ]

    6.  Combination of dimension and metric order bys:
        [
          ${formatJson(dimensionAlphaAscending)},
          ${formatJson(metricDescending)},
        ]

    7.  Order by multiple dimensions and metrics:
        [
          ${formatJson(dimensionAlphaAscending)},
          ${formatJson(dimensionNumericAscending)},
          ${formatJson(metricDescending)},
        ]

    The dimensions and metrics in order_bys must also be present in the report
    request's "dimensions" and "metrics" arguments, respectively.
    `;
}

const RUN_REPORT_DESCRIPTION = `
Runs a Google Analytics Data API report.

Note that the reference docs at
https://developers.google.com/analytics/devguides/reporting/data/v1/rest/v1beta
all use camelCase field names, but this tool accepts either camelCase or
snake_case field names for nested objects. The server will automatically
convert snake_case keys to the format required by the API. The protocol buffers
for the Data API are available at
https://github.com/googleapis/googleapis/tree/master/google/analytics/data/v1beta.

## Hints for arguments

Here are some hints that outline the expected format and requirements for
arguments.

### Hints for \`dimensions\`

The \`dimensions\` list must consist solely of either of the following:

1.  Standard dimensions defined in the HTML table at
    https://developers.google.com/analytics/devguides/reporting/data/v1/api-schema#dimensions.
    These dimensions are available to *every* property.
2.  Custom dimensions for the \`property_id\`. Use the
    \`get_custom_dimensions_and_metrics\` tool to retrieve the list of custom
    dimensions for a property.

### Hints for \`metrics\`

The \`metrics\` list must consist solely of either of the following:

1.  Standard metrics defined in the HTML table at
    https://developers.google.com/analytics/devguides/reporting/data/v1/api-schema#metrics.
    These metrics are available to *every* property.
2.  Custom metrics for the \`property_id\`. Use the
    \`get_custom_dimensions_and_metrics\` tool to retrieve the list of custom
    metrics for a property.

### Hints for \`date_ranges\`:
${getDateRangesHints()}

### Hints for \`dimension_filter\`:
${getDimensionFilterHints()}

### Hints for \`metric_filter\`:
${getMetricFilterHints()}

### Hints for \`order_bys\`:
${getOrderBysHints()}
`;

const RUN_REALTIME_REPORT_DESCRIPTION = `
Runs a Google Analytics Data API realtime report.

See
https://developers.google.com/analytics/devguides/reporting/data/v1/realtime-basics
for more information.

### Hints for \`dimensions\`

The \`dimensions\` list must consist solely of either of the following:

1.  Realtime standard dimensions defined in the HTML table at
    https://developers.google.com/analytics/devguides/reporting/data/v1/realtime-api-schema#dimensions.
    These dimensions are available to *every* property.
2.  User-scoped custom dimensions for the \`property_id\`. Use the
    \`get_custom_dimensions_and_metrics\` tool to retrieve the list of custom
    dimensions for a property, and look for the custom
    dimensions with an \`apiName\` that begins with "customUser:".

### Hints for \`metrics\`

The \`metrics\` list must consist solely of the Realtime standard
metrics defined in the HTML table at
https://developers.google.com/analytics/devguides/reporting/data/v1/realtime-api-schema#metrics.
These metrics are available to *every* property.

Realtime reports can't use custom metrics.

### Hints for \`dimension_filter\`:
${getDimensionFilterHints()}

### Hints for \`metric_filter\`:
${getMetricFilterHints()}

### Hints for \`order_bys\`:
${getOrderBysHints()}
`;

function sanitizeOptionalBoolean(value) {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'string') {
    return value.toLowerCase() === 'true';
  }
  return Boolean(value);
}

export function registerReportingTools(server) {
  server.registerTool(
    'run_report',
    {
      title: 'Run a Google Analytics Data API report',
      description: RUN_REPORT_DESCRIPTION,
      inputSchema: {
        property_id: propertyIdSchema,
        date_ranges: z.array(z.record(z.any())).min(1),
        dimensions: dimensionsArraySchema,
        metrics: metricsArraySchema,
        dimension_filter: z.record(z.any()).optional(),
        metric_filter: z.record(z.any()).optional(),
        order_bys: z.array(z.record(z.any())).optional(),
        limit: z.number().int().positive().max(250000).optional(),
        offset: z.number().int().min(0).optional(),
        currency_code: z.string().min(1).optional(),
        return_property_quota: z.union([z.boolean(), z.string()]).optional(),
      },
      outputSchema: {
        report: z.record(z.any()),
      },
    },
    async (args) => {
      const dataClient = getDataClient();
      const property = constructPropertyResourceName(args.property_id);

      const dateRanges = (args.date_ranges || []).map((dr) => camelizeKeys(dr));
      const dimensionFilter = args.dimension_filter
        ? camelizeKeys(args.dimension_filter)
        : undefined;
      const metricFilter = args.metric_filter
        ? camelizeKeys(args.metric_filter)
        : undefined;
      const orderBys = args.order_bys
        ? args.order_bys.map((order) => camelizeKeys(order))
        : undefined;

      const request = {
        property,
        dimensions: args.dimensions.map((name) => ({ name })),
        metrics: args.metrics.map((name) => ({ name })),
        dateRanges,
        returnPropertyQuota: sanitizeOptionalBoolean(args.return_property_quota),
      };

      if (dimensionFilter) {
        request.dimensionFilter = dimensionFilter;
      }

      if (metricFilter) {
        request.metricFilter = metricFilter;
      }

      if (orderBys) {
        request.orderBys = orderBys;
      }

      if (args.limit !== undefined) {
        request.limit = args.limit;
      }

      if (args.offset !== undefined) {
        request.offset = args.offset;
      }

      if (args.currency_code !== undefined) {
        request.currencyCode = args.currency_code;
      }

      const [response] = await dataClient.runReport(request);
      const report = toPlainObject(response);

      return {
        content: [
          {
            type: 'text',
            text: formatJson(report),
          },
        ],
        structuredContent: { report },
      };
    },
  );

  server.registerTool(
    'run_realtime_report',
    {
      title: 'Run a Google Analytics realtime report',
      description: RUN_REALTIME_REPORT_DESCRIPTION,
      inputSchema: {
        property_id: propertyIdSchema,
        dimensions: dimensionsArraySchema,
        metrics: metricsArraySchema,
        dimension_filter: z.record(z.any()).optional(),
        metric_filter: z.record(z.any()).optional(),
        order_bys: z.array(z.record(z.any())).optional(),
        limit: z.number().int().positive().max(250000).optional(),
        offset: z.number().int().min(0).optional(),
        return_property_quota: z.union([z.boolean(), z.string()]).optional(),
      },
      outputSchema: {
        report: z.record(z.any()),
      },
    },
    async (args) => {
      const dataClient = getDataClient();
      const property = constructPropertyResourceName(args.property_id);

      const dimensionFilter = args.dimension_filter
        ? camelizeKeys(args.dimension_filter)
        : undefined;
      const metricFilter = args.metric_filter
        ? camelizeKeys(args.metric_filter)
        : undefined;
      const orderBys = args.order_bys
        ? args.order_bys.map((order) => camelizeKeys(order))
        : undefined;

      const request = {
        property,
        dimensions: args.dimensions.map((name) => ({ name })),
        metrics: args.metrics.map((name) => ({ name })),
        returnPropertyQuota: sanitizeOptionalBoolean(args.return_property_quota),
      };

      if (dimensionFilter) {
        request.dimensionFilter = dimensionFilter;
      }

      if (metricFilter) {
        request.metricFilter = metricFilter;
      }

      if (orderBys) {
        request.orderBys = orderBys;
      }

      if (args.limit !== undefined) {
        request.limit = args.limit;
      }

      if (args.offset !== undefined) {
        request.offset = args.offset;
      }

      const [response] = await dataClient.runRealtimeReport(request);
      const report = toPlainObject(response);

      return {
        content: [
          {
            type: 'text',
            text: formatJson(report),
          },
        ],
        structuredContent: { report },
      };
    },
  );

  server.registerTool(
    'get_custom_dimensions_and_metrics',
    {
      title:
        'Retrieve custom dimensions and metrics for a Google Analytics property',
      inputSchema: {
        property_id: propertyIdSchema,
      },
      outputSchema: {
        custom_dimensions: z.array(z.record(z.any())),
        custom_metrics: z.array(z.record(z.any())),
      },
    },
    async ({ property_id: propertyId }) => {
      const dataClient = getDataClient();
      const property = constructPropertyResourceName(propertyId);
      const name = `${property}/metadata`;
      const [metadata] = await dataClient.getMetadata({ name });
      const plain = toPlainObject(metadata);

      const customDimensions = (plain.dimensions || []).filter(
        (dimension) => dimension.customDefinition,
      );
      const customMetrics = (plain.metrics || []).filter(
        (metric) => metric.customDefinition,
      );

      const response = {
        custom_dimensions: customDimensions,
        custom_metrics: customMetrics,
      };

      return {
        content: [
          {
            type: 'text',
            text: formatJson(response),
          },
        ],
        structuredContent: response,
      };
    },
  );
}
