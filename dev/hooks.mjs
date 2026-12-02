// DEV ONLY: resolve the platform's bare `sdk` imports to the local mocks.
const MAP = {
  sdk: new URL('./sdk/index.mjs', import.meta.url).href,
  'sdk/db': new URL('./sdk/db.mjs', import.meta.url).href,
  'sdk/api': new URL('./sdk/index.mjs', import.meta.url).href,
  'sdk/fetch': new URL('./sdk/index.mjs', import.meta.url).href,
};

export async function resolve(specifier, context, next) {
  if (MAP[specifier]) return { url: MAP[specifier], shortCircuit: true };
  return next(specifier, context);
}
