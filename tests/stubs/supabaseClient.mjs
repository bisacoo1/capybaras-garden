// Test double for supabaseClient.ts. Tests replace `calls` and `responses` per case.
export const supabaseState = { responses: {}, inserts: [], rpcs: [] };
const builder = (table) => {
  const chain = {
    select: () => chain,
    eq: () => chain,
    order: () => chain,
    limit: () => chain,
    maybeSingle: async () => supabaseState.responses[table] ?? { data: null, error: null },
    single: async () => supabaseState.responses[table] ?? { data: null, error: null },
    insert: async (row) => {
      supabaseState.inserts.push({ table, row });
      return supabaseState.responses[`${table}:insert`] ?? { data: null, error: null };
    },
  };
  return chain;
};
export const getSupabaseClient = () => ({
  from: (table) => builder(table),
  rpc: async (name, args) => {
    supabaseState.rpcs.push({ name, args });
    return supabaseState.responses[`rpc:${name}`] ?? { data: null, error: null };
  },
});
