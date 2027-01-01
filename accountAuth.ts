import { useEffect, useState } from 'react';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';
import {
  isTestingAccountUsername,
  isValidUsername,
  normalizeUsername,
} from './accountRules';
import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient';

WebBrowser.maybeCompleteAuthSession();

export type OAuthProvider = 'google' | 'apple';

// Resolves true only after Supabase reports a signed-in session whose
// player_profiles.username is the testing account (BRAD001). Signing out, a
// different account, or a failed profile load always resolves false.
export function useIsTestingAccount(): boolean {
  const [isTestingAccount, setIsTestingAccount] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      setIsTestingAccount(false);
      return undefined;
    }

    const client = getSupabaseClient();
    let mounted = true;
    let currentUserId: string | null = null;

    const resolveUser = async (userId: string | null) => {
      if (!userId) {
        if (mounted && currentUserId === null) setIsTestingAccount(false);
        return;
      }
      try {
        const { data, error } = await client
          .from('player_profiles')
          .select('username')
          .eq('user_id', userId)
          .maybeSingle();
        if (!mounted || currentUserId !== userId) return;
        setIsTestingAccount(!error && isTestingAccountUsername(data?.username));
      } catch {
        if (mounted && currentUserId === userId) setIsTestingAccount(false);
      }
    };

    const handleUser = (userId: string | null) => {
      currentUserId = userId;
      setIsTestingAccount(false);
      void resolveUser(userId);
    };

    const { data: authListener } = client.auth.onAuthStateChange((_event, session) => {
      handleUser(session?.user.id ?? null);
    });
    void client.auth
      .getSession()
      .then(({ data }) => {
        if (mounted) handleUser(data.session?.user.id ?? null);
      })
      .catch(() => {
        if (mounted) setIsTestingAccount(false);
      });

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  return isTestingAccount;
}

export const signUpWithEmail = async (
  email: string,
  password: string,
  username: string,
) => {
  const normalizedUsername = normalizeUsername(username);
  if (!isValidUsername(normalizedUsername)) {
    throw new Error('Username must be 3–20 characters, start with a letter, and use only letters, numbers, or _.');
  }
  if (password.length < 8) {
    throw new Error('Password must be at least 8 characters.');
  }
  if (!email.trim()) {
    throw new Error('Enter your email address.');
  }
  const { data, error } = await getSupabaseClient().auth.signUp({
    email: email.trim(),
    password,
    options: {
      data: {
        nickname: normalizedUsername,
        username: normalizedUsername,
      },
    },
  });
  if (error) throw error;
  return { confirmationRequired: !data.session };
};

export const signInWithUsername = async (username: string, password: string) => {
  const normalizedUsername = normalizeUsername(username);
  if (!normalizedUsername) throw new Error('Enter your username.');
  if (!password) throw new Error('Enter your password.');
  const client = getSupabaseClient();

  if (normalizedUsername.includes('@')) {
    const { error } = await client.auth.signInWithPassword({
      email: normalizedUsername,
      password,
    });
    if (error) throw error;
    return;
  }

  const { data, error } = await client.functions.invoke<{
    access_token: string;
    refresh_token: string;
  }>('sign-in-with-username', {
    body: { username: normalizedUsername, password },
  });
  if (error instanceof FunctionsFetchError) {
    throw new Error(
      'Could not reach username sign-in. Check your connection and deploy the sign-in-with-username Supabase function.',
    );
  }
  if (error instanceof FunctionsHttpError) {
    let responseBody: unknown;
    try {
      responseBody = await error.context.json();
    } catch {
      throw new Error(`Username sign-in failed (HTTP ${error.context.status}).`);
    }
    if (
      responseBody !== null &&
      typeof responseBody === 'object' &&
      'error' in responseBody &&
      typeof responseBody.error === 'string'
    ) {
      throw new Error(responseBody.error);
    }
    throw new Error(`Username sign-in failed (HTTP ${error.context.status}).`);
  }
  if (error) throw error;
  if (!data?.access_token || !data.refresh_token) {
    throw new Error('Username sign-in returned an incomplete session.');
  }
  const { error: sessionError } = await client.auth.setSession({
    access_token: data.access_token,
    refresh_token: data.refresh_token,
  });
  if (sessionError) throw sessionError;
};

export const setAccountUsername = async (username: string) => {
  const normalizedUsername = normalizeUsername(username);
  if (!isValidUsername(normalizedUsername)) {
    throw new Error('Username must be 3–20 characters, start with a letter, and use only letters, numbers, or _.');
  }

  const client = getSupabaseClient();
  const { data: userData, error: userError } = await client.auth.getUser();
  if (userError) throw userError;
  if (!userData.user) throw new Error('Sign in before setting a username.');

  const { data, error } = await client
    .from('player_profiles')
    .update({ username: normalizedUsername })
    .eq('user_id', userData.user.id)
    .select('username')
    .maybeSingle();
  if (error?.code === '23505') throw new Error('That username is already in use.');
  if (error) throw error;
  if (!data?.username) throw new Error('Could not save a username to this account. Please try again.');

  return data.username;
};

export const signInWithProvider = async (provider: OAuthProvider) => {
  const client = getSupabaseClient();
  const redirectTo = Linking.createURL('auth/callback');
  const { data, error } = await client.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo,
      skipBrowserRedirect: Platform.OS !== 'web',
    },
  });
  if (error) throw error;
  if (Platform.OS === 'web') return;
  if (!data.url) throw new Error('The sign-in provider did not return an authorization URL.');

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type === 'cancel' || result.type === 'dismiss') return;
  if (result.type !== 'success') throw new Error('Sign-in did not complete.');

  const code = new URL(result.url).searchParams.get('code');
  if (!code) throw new Error('The sign-in callback did not include an authorization code.');
  const { error: exchangeError } = await client.auth.exchangeCodeForSession(code);
  if (exchangeError) throw exchangeError;
};

export const signOutAccount = async () => {
  const { error } = await getSupabaseClient().auth.signOut();
  if (error) throw error;
};

export type SupabaseSession = {
  configured: boolean;
  authReady: boolean;
  user: { id: string } | null;
};

// Shared sign-in probe: reports whether Supabase is configured and who is
// signed in. Guests (no Supabase or not signed in) get the defaults.
export function useSupabaseSession(): SupabaseSession {
  const configured = isSupabaseConfigured();
  const [authReady, setAuthReady] = useState(!configured);
  const [user, setUser] = useState<{ id: string } | null>(null);

  useEffect(() => {
    if (!configured) return undefined;
    let mounted = true;
    const client = getSupabaseClient();
    const { data: authListener } = client.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      setUser(session?.user ? { id: session.user.id } : null);
      setAuthReady(true);
    });
    client.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        setUser(data.session?.user ? { id: data.session.user.id } : null);
        setAuthReady(true);
      })
      .catch(() => {
        if (mounted) setAuthReady(true);
      });
    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, [configured]);

  return { configured, authReady, user };
}
