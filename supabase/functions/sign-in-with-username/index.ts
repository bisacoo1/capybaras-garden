import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

// Behind Supabase's gateway the original caller is in x-forwarded-for; take the first hop.
const callerAddress = (request: Request) =>
  request.headers.get('cf-connecting-ip')?.trim() ||
  request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
  request.headers.get('x-real-ip')?.trim() ||
  'unknown';

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (request.method !== 'POST') {
    return Response.json({ error: 'Method not allowed.' }, { status: 405, headers: corsHeaders });
  }

  let credentials: unknown;
  try {
    credentials = await request.json();
  } catch {
    return Response.json({ error: 'Invalid request.' }, { status: 400, headers: corsHeaders });
  }

  if (!isRecord(credentials)) {
    return Response.json({ error: 'Invalid request.' }, { status: 400, headers: corsHeaders });
  }
  const username = typeof credentials.username === 'string' ? credentials.username.trim() : '';
  const password = typeof credentials.password === 'string' ? credentials.password : '';
  if (!/^[A-Za-z][A-Za-z0-9_]{2,19}$/.test(username) || !password) {
    return Response.json(
      { error: 'Invalid username or password.' },
      { status: 400, headers: corsHeaders },
    );
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const publishableKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!supabaseUrl || !serviceRoleKey || !publishableKey) {
    console.error('Username sign-in is missing Supabase function secrets.');
    return Response.json({ error: 'Account sign-in is temporarily unavailable.' }, {
      status: 500,
      headers: corsHeaders,
    });
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Rate limit by username and by caller IP. Both keys are checked before any password is tried.
  const userKey = `user:${username.toLowerCase()}`;
  const ipKey = `ip:${callerAddress(request)}`;
  const limits = await Promise.all(
    [userKey, ipKey].map((key) => adminClient.rpc('is_sign_in_allowed', { p_key: key })),
  );
  const limitError = limits.find((result) => result.error)?.error;
  if (limitError) {
    console.error('Sign-in rate limit check failed.', limitError.message);
    return Response.json({ error: 'Account sign-in is temporarily unavailable.' }, {
      status: 500,
      headers: corsHeaders,
    });
  }
  if (!limits.every((result) => result.data === true)) {
    return Response.json(
      { error: 'Too many failed sign-in attempts. Wait 15 minutes and try again.' },
      { status: 429, headers: corsHeaders },
    );
  }

  const recordFailure = async () => {
    await Promise.all([userKey, ipKey].map((key) =>
      adminClient.rpc('record_sign_in_failure', { p_key: key }),
    ));
  };

  const { data: email, error: lookupError } = await adminClient.rpc(
    'lookup_auth_email_for_username',
    { p_username: username },
  );
  if (lookupError) {
    console.error('Username lookup failed.', lookupError.message);
    return Response.json({ error: 'Account sign-in is temporarily unavailable.' }, {
      status: 500,
      headers: corsHeaders,
    });
  }

  if (!email) {
    await recordFailure();
    return Response.json(
      { error: 'Invalid username or password.' },
      { status: 400, headers: corsHeaders },
    );
  }

  const authClient = createClient(supabaseUrl, publishableKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await authClient.auth.signInWithPassword({ email, password });
  if (error || !data.session) {
    await recordFailure();
    return Response.json(
      { error: 'Invalid username or password.' },
      { status: 400, headers: corsHeaders },
    );
  }

  await adminClient.rpc('clear_sign_in_failures', { p_key: userKey });

  return Response.json(
    {
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
    },
    { headers: corsHeaders },
  );
});
