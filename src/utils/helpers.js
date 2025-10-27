const DEFAULT_PROPERTY_ID = process.env.GA_DEFAULT_PROPERTY_ID ?? '';

export function constructPropertyResourceName(input) {
  let candidate = input;
  if (
    candidate === undefined ||
    candidate === null ||
    (typeof candidate === 'string' && candidate.trim() === '')
  ) {
    candidate = DEFAULT_PROPERTY_ID || candidate;
  }

  if (typeof candidate === 'number' && Number.isInteger(candidate)) {
    return `properties/${candidate}`;
  }

  if (typeof candidate === 'string') {
    const trimmed = candidate.trim();
    if (/^\d+$/.test(trimmed)) {
      return `properties/${trimmed}`;
    }
    if (trimmed.startsWith('properties/')) {
      const parts = trimmed.split('/');
      const numericPart = parts[parts.length - 1];
      if (/^\d+$/.test(numericPart)) {
        return `properties/${numericPart}`;
      }
    }
  }

  const baseMessage = `Invalid property ID: ${input}. Expected a number or 'properties/{number}'.`;
  const help =
    DEFAULT_PROPERTY_ID && !input
      ? ' The GA_DEFAULT_PROPERTY_ID environment variable is set but invalid.'
      : ' Set the GA_DEFAULT_PROPERTY_ID environment variable or supply a valid property identifier.';
  throw new TypeError(`${baseMessage}${help}`);
}

export function toPlainObject(value) {
  if (value === null || value === undefined) {
    return value;
  }

  if (typeof value.toJSON === 'function') {
    return value.toJSON();
  }

  if (typeof value.toObject === 'function') {
    return value.toObject();
  }

  if (Array.isArray(value)) {
    return value.map((item) => toPlainObject(item));
  }

  if (typeof value === 'object') {
    return JSON.parse(
      JSON.stringify(value, (_key, innerValue) =>
        typeof innerValue === 'bigint' ? innerValue.toString() : innerValue,
      ),
    );
  }

  return value;
}

export function formatJson(value) {
  return JSON.stringify(
    value,
    (_key, innerValue) =>
      typeof innerValue === 'bigint' ? innerValue.toString() : innerValue,
    2,
  );
}

export function camelizeKeys(value) {
  if (Array.isArray(value)) {
    return value.map((item) => camelizeKeys(item));
  }

  if (value && typeof value === 'object' && !(value instanceof Date)) {
    return Object.entries(value).reduce((acc, [key, v]) => {
      const camelKey =
        typeof key === 'string'
          ? key.replace(/_([a-zA-Z0-9])/g, (_, char) => char.toUpperCase())
          : key;
      acc[camelKey] = camelizeKeys(v);
      return acc;
    }, {});
  }

  return value;
}
