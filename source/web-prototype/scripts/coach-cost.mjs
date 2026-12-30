// USD per million tokens. Standard, short context, no tool calls.
// https://developers.openai.com/api/docs/pricing
export const priceDate = "2026-12-30";
export const defaultModel = "gpt-6.3-astra";
export const maxOutput = 650;
export const rates = {
  "gpt-6.3-astra": {
    input: 8,
    output: 40,
    read: 0.4,
    write30: 10,
    write12: 20,
  },
  "gpt-6.2-sol": { input: 2, output: 10, read: 0.1, write30: 2.5, write12: 5 },
  "gpt-6.1-terra": {
    input: 1,
    output: 5,
    read: 0.05,
    write30: 1.25,
    write12: 2.5,
  },
  "gpt-6-luna": {
    input: 0.1,
    output: 0.5,
    read: 0.01,
    write30: 0.125,
    write12: 0.25,
  },
};

export function rateFor(model) {
  const key = String(model).replace(/-\d{4}-\d{2}-\d{2}$/, "");
  return Object.hasOwn(rates, key) ? rates[key] : null;
}

// Integer nanodollars avoid rounding a small request to zero. Cache reads
// and writes are subsets of input. Reasoning already counts towards output.
export function measure(response, requestedModel) {
  const u = response?.usage;
  if (!u) return null;
  const input = u.input_tokens,
    output = u.output_tokens;
  const valid = (n) => Number.isSafeInteger(n) && n >= 0;
  if (!valid(input) || !valid(output)) return null;
  const details = u.input_tokens_details;
  const read = details?.cached_tokens ?? 0;
  const ttl = details?.cache_write_tokens_details;
  const write12 = ttl?.ttl_12h_tokens ?? 0;
  // This integration never requests 12-hour retention.
  const writes =
    details?.cache_write_tokens ?? (ttl?.ttl_30m_tokens ?? 0) + write12;
  const write30 = ttl?.ttl_30m_tokens ?? writes - write12;
  const ordinary = input - read - writes;
  const price = rateFor(response.model || requestedModel);
  const estimate =
    price &&
    input <= 272000 &&
    output <= maxOutput &&
    [undefined, null, "default", "auto"].includes(response.service_tier) &&
    [ordinary, read, writes, write12, write30].every(valid) &&
    write30 + write12 === writes
      ? Math.round(
          1000 *
            (price.input * ordinary +
              price.read * read +
              price.write30 * write30 +
              price.write12 * write12 +
              price.output * output),
        )
      : null;
  return { input, output, nanoUSD: estimate };
}
