// Lets Node run the app's TypeScript modules: extensionless local imports resolve to .ts files,
// and native/network modules are swapped for test stubs.
const STUBS = {
  '@react-native-async-storage/async-storage': new URL('./stubs/asyncStorage.mjs', import.meta.url).href,
};
const LOCAL_STUBS = {
  './supabaseClient': new URL('./stubs/supabaseClient.mjs', import.meta.url).href,
  './supabaseClient.ts': new URL('./stubs/supabaseClient.mjs', import.meta.url).href,
  './gameStore': new URL('./stubs/gameStore.mjs', import.meta.url).href,
  './gameStore.ts': new URL('./stubs/gameStore.mjs', import.meta.url).href,
};

export async function resolve(specifier, context, next) {
  if (STUBS[specifier]) return { url: STUBS[specifier], shortCircuit: true };
  if (LOCAL_STUBS[specifier]) return { url: LOCAL_STUBS[specifier], shortCircuit: true };
  let result;
  try {
    result = await next(specifier, context);
  } catch (error) {
    if (error.code === 'ERR_MODULE_NOT_FOUND' && specifier.startsWith('.') && !/\.\w+$/.test(specifier)) {
      result = await next(`${specifier}.ts`, context);
    } else {
      throw error;
    }
  }
  // JSON modules need an explicit import attribute; the app's bundler does not require one.
  if (result.url.endsWith('.json')) {
    return { ...result, importAttributes: { ...result.importAttributes, type: 'json' } };
  }
  return result;
}
