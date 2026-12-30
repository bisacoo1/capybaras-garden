import { useCallback, useEffect, useRef, useState } from 'react';
import NetInfo from '@react-native-community/netinfo';
import type { Session } from '@supabase/supabase-js';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  getLastSyncedSave,
  prepareAccountSave,
  prepareGuestSave,
  syncCurrentGameSave,
  type SaveSyncResult,
} from './accountSave';
import {
  setAccountUsername,
  signInWithUsername,
  signOutAccount,
  signUpWithEmail,
} from './accountAuth';
import {
  isTestingAccountUsername,
  isValidUsername,
  normalizeUsername,
} from './accountRules';
import { useGameStore } from './gameStore';
import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient';

const describeSyncResult = (result: SaveSyncResult) =>
  result.discardedLocalChanges
    ? 'Your progress changed on another device. Unsynced changes here were backed up.'
    : 'Account progress is up to date.';

type SyncStatus = 'guest' | 'syncing' | 'synced' | 'pending' | 'offline' | 'error';
type AuthMode = 'sign-in' | 'sign-up';
type AccountProfile = {
  userId: string;
  username: string | null;
  error?: string;
};

const errorMessage = (error: unknown) => {
  if (error instanceof Error) return error.message;
  if (
    error !== null &&
    typeof error === 'object' &&
    'message' in error &&
    typeof error.message === 'string'
  ) {
    return error.message;
  }
  return 'The account request failed. Please try again.';
};

export default function AccountPanel({
  onContinue,
  onContinueAsGuest,
}: {
  onContinue?: () => void;
  onContinueAsGuest?: () => void;
}) {
  const supabaseConfigured = isSupabaseConfigured();
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(!supabaseConfigured);
  const [busy, setBusy] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('guest');
  const [syncMessage, setSyncMessage] = useState('');
  const [authError, setAuthError] = useState('');
  const [authMode, setAuthMode] = useState<AuthMode>('sign-in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [accountProfile, setAccountProfile] = useState<AccountProfile | null>(null);
  const [usernameToClaim, setUsernameToClaim] = useState('');
  const [authNotice, setAuthNotice] = useState('');
  const [online, setOnline] = useState(true);
  const onlineRef = useRef(true);
  const wasOnlineRef = useRef<boolean | null>(null);
  const cloudReadyRef = useRef(false);
  const synchronizingRef = useRef(false);
  const syncStatusRef = useRef(syncStatus);
  const sessionIdRef = useRef<string | null>(null);
  const updateSyncStatus = (status: SyncStatus) => {
    syncStatusRef.current = status;
    setSyncStatus(status);
  };

  useEffect(() => {
    if (!supabaseConfigured) return;

    const client = getSupabaseClient();
    let mounted = true;
    const { data: authListener } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (mounted) {
        setSession(nextSession);
        setAuthReady(true);
        setAuthError('');
      }
    });
    void client.auth.getSession().then(({ data, error }) => {
      if (!mounted) return;
      if (error) setAuthError(`Could not restore sign-in: ${error.message}`);
      setSession(data.session);
      setAuthReady(true);
    }).catch((error: unknown) => {
      if (!mounted) return;
      setAuthError(`Could not restore sign-in: ${errorMessage(error)}`);
      setAuthReady(true);
    });

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, [supabaseConfigured]);

  const syncAccount = useCallback(async (userId: string) => {
    if (synchronizingRef.current) return;
    synchronizingRef.current = true;
    cloudReadyRef.current = false;
    updateSyncStatus('syncing');
    setSyncMessage('Checking your account progress…');

    try {
      const result = await prepareAccountSave(userId);
      updateSyncStatus('synced');
      setSyncMessage(describeSyncResult(result));
      cloudReadyRef.current = true;
    } catch (error) {
      const message = errorMessage(error);
      updateSyncStatus(onlineRef.current ? 'error' : 'offline');
      setSyncMessage(
        onlineRef.current
          ? `Account progress could not sync: ${message}`
          : 'Offline. Progress remains saved on this device.',
      );
    } finally {
      synchronizingRef.current = false;
    }
  }, []);

  const syncPendingSave = useCallback(async (userId: string) => {
    const expectedSave = await getLastSyncedSave(userId);
    if (!expectedSave) {
      await syncAccount(userId);
      return;
    }
    if (synchronizingRef.current) return;
    synchronizingRef.current = true;
    cloudReadyRef.current = false;
    updateSyncStatus('syncing');
    setSyncMessage('Syncing your account progress…');

    try {
      const result = await syncCurrentGameSave(userId, expectedSave);
      updateSyncStatus('synced');
      setSyncMessage(describeSyncResult(result));
      cloudReadyRef.current = true;
    } catch (error) {
      updateSyncStatus(onlineRef.current ? 'error' : 'offline');
      setSyncMessage(
        onlineRef.current
          ? `Account progress could not sync: ${errorMessage(error)}`
          : 'Offline. Progress remains saved on this device.',
      );
    } finally {
      synchronizingRef.current = false;
    }
  }, [syncAccount]);

  const userId = session?.user.id;
  useEffect(() => {
    if (!userId) return;

    let mounted = true;
    void (async () => {
      try {
        const { data, error } = await getSupabaseClient()
          .from('player_profiles')
          .select('username')
          .eq('user_id', userId)
          .maybeSingle();
        if (!mounted) return;
        if (error) {
          const message = `Could not load account username: ${error.message}`;
          setAuthError(message);
          setAccountProfile({ userId, username: null, error: message });
          return;
        }
        setAccountProfile({ userId, username: data?.username ?? null });
      } catch (error) {
        if (mounted) {
          const message = `Could not load account username: ${errorMessage(error)}`;
          setAuthError(message);
          setAccountProfile({ userId, username: null, error: message });
        }
      }
    })();

    return () => {
      mounted = false;
    };
  }, [userId]);
  const accountProfileForSession =
    userId && accountProfile?.userId === userId ? accountProfile : null;
  const accountUsername = accountProfileForSession?.username ?? null;
  // Testing grant for the BRAD001 account. It changes only the signed-in save, which syncs as usual.
  const isTestingAccount = isTestingAccountUsername(accountUsername);
  const grantTestingCurrency = useGameStore((state) => state.grantTestingCurrency);

  useEffect(() => {
    sessionIdRef.current = userId ?? null;
    if (!userId) {
      cloudReadyRef.current = false;
      return;
    }
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) return syncAccount(userId);
      return undefined;
    });
    return () => {
      cancelled = true;
    };
  }, [userId, syncAccount]);

  useEffect(
    () =>
      NetInfo.addEventListener((state) => {
        const nextOnline = state.isConnected === true;
        onlineRef.current = nextOnline;
        setOnline(nextOnline);
        if (
          nextOnline &&
          wasOnlineRef.current === false &&
          sessionIdRef.current &&
          (syncStatusRef.current === 'offline' || syncStatusRef.current === 'error')
        ) {
          void syncPendingSave(sessionIdRef.current);
        }
        wasOnlineRef.current = nextOnline;
      }),
    [syncPendingSave],
  );

  useEffect(() => {
    if (!userId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = useGameStore.subscribe(() => {
      if (!cloudReadyRef.current) return;
      if (timer) clearTimeout(timer);
      updateSyncStatus('pending');
      setSyncMessage('Saving account progress…');
      timer = setTimeout(() => {
        cloudReadyRef.current = false;
        void getLastSyncedSave(userId)
          .then((baseline) => {
            if (!baseline) throw new Error('The cloud sync baseline is missing.');
            return syncCurrentGameSave(userId, baseline);
          })
          .then((result) => {
            cloudReadyRef.current = true;
            updateSyncStatus('synced');
            setSyncMessage(describeSyncResult(result));
          })
          .catch((error: unknown) => {
            const message = errorMessage(error);
            updateSyncStatus(onlineRef.current ? 'error' : 'offline');
            setSyncMessage(
              onlineRef.current
                ? `Account progress could not sync: ${message}`
                : 'Offline. Progress remains saved on this device.',
            );
          });
      }, 900);
    });
    return () => {
      if (timer) clearTimeout(timer);
      unsubscribe();
    };
  }, [userId]);

  const submitAuth = async () => {
    setBusy(true);
    setAuthError('');
    setAuthNotice('');
    try {
      if (authMode === 'sign-up') {
        const result = await signUpWithEmail(email, password, username);
        setPassword('');
        if (result.confirmationRequired) {
          setAuthNotice('Check your inbox to confirm your account, then sign in here.');
          setAuthMode('sign-in');
        }
      } else {
        await signInWithUsername(username, password);
        setPassword('');
      }
    } catch (error) {
      setAuthError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const retrySync = () => {
    if (userId) void syncPendingSave(userId);
  };

  const submitAccountUsername = async () => {
    if (busy) return;
    setBusy(true);
    setAuthError('');
    setAuthNotice('');
    try {
      if (!userId) throw new Error('Sign in before setting a username.');
      const savedUsername = await setAccountUsername(usernameToClaim);
      setAccountProfile({ userId, username: savedUsername });
      setUsernameToClaim('');
      setAuthNotice('Username saved. You can now sign in with it and your password.');
    } catch (error) {
      setAuthError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const continueAsGuest = async () => {
    if (busy) return;
    setBusy(true);
    setAuthError('');
    try {
      await prepareGuestSave();
      onContinueAsGuest?.();
    } catch (error) {
      setAuthError(`Could not open this device's guest save: ${errorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    if (busy || syncStatus !== 'synced') return;
    setBusy(true);
    setAuthError('');
    try {
      await signOutAccount();
      await prepareGuestSave();
      setEmail('');
      setPassword('');
      setUsername('');
      setAuthMode('sign-in');
    } catch (error) {
      setAuthError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  if (!authReady) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color="#8b5135" />
        <Text style={styles.description}>Checking account…</Text>
      </View>
    );
  }

  if (!supabaseConfigured) {
    return (
      <View style={styles.container}>
        <Text style={styles.heading}>Account</Text>
        <Text style={styles.description}>
          Guest progress is saved on this device. Add a valid Supabase URL and publishable key to
          .env.local to enable username accounts and Supabase account progress.
        </Text>
        {onContinueAsGuest && (
          <AccountButton
            label="Play as guest"
            disabled={busy}
            onPress={() => void continueAsGuest()}
          />
        )}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>Account</Text>
      {!session ? (
        <>
          <Text style={styles.description}>
            Sign in with a username, or use your email for an older account. New accounts need an
            email too. Guest progress stays on this device.
          </Text>
          {authMode === 'sign-up' && (
            <TextInput
              accessibilityLabel="Username"
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={20}
              onChangeText={setUsername}
              placeholder="Username (3–20 letters, numbers, _)"
              placeholderTextColor="#96775f"
              style={styles.input}
              value={username}
            />
          )}
          {authMode === 'sign-up' && (
            <TextInput
              accessibilityLabel="Email address"
              autoCapitalize="none"
              autoComplete="email"
              autoCorrect={false}
              keyboardType="email-address"
              onChangeText={setEmail}
              placeholder="Email address"
              placeholderTextColor="#96775f"
              style={styles.input}
              textContentType="emailAddress"
              value={email}
            />
          )}
          {authMode === 'sign-in' && (
            <TextInput
              accessibilityLabel="Username"
              autoCapitalize="none"
              autoComplete="username"
              autoCorrect={false}
              onChangeText={setUsername}
              placeholder="Username"
              placeholderTextColor="#96775f"
              style={styles.input}
              textContentType="username"
              value={username}
            />
          )}
          <TextInput
            accessibilityLabel="Password"
            autoCapitalize="none"
            autoComplete={authMode === 'sign-up' ? 'new-password' : 'current-password'}
            onChangeText={setPassword}
            placeholder={authMode === 'sign-up' ? 'Password (8+ characters)' : 'Password'}
            placeholderTextColor="#96775f"
            secureTextEntry
            style={styles.input}
            textContentType={authMode === 'sign-up' ? 'newPassword' : 'password'}
            value={password}
          />
          <AccountButton
            label={authMode === 'sign-up' ? 'Create account' : 'Sign in'}
            disabled={busy}
            onPress={() => void submitAuth()}
          />
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => {
              setAuthMode(authMode === 'sign-up' ? 'sign-in' : 'sign-up');
              setAuthError('');
              setAuthNotice('');
            }}
            style={styles.modeButton}
          >
            <Text style={styles.modeText}>
              {authMode === 'sign-up' ? 'Already have an account? Sign in' : 'New here? Create an account'}
            </Text>
          </Pressable>
          {onContinueAsGuest && (
            <AccountButton
              label="Play as guest"
              disabled={busy}
              onPress={() => void continueAsGuest()}
            />
          )}
        </>
      ) : (
        <>
          <Text style={styles.description}>
            {accountUsername
              ? `Signed in as ${accountUsername}. Your progress is saved to your Supabase account.`
              : 'Signed in. Your progress is saved to your Supabase account.'}
          </Text>
          {accountProfileForSession && !accountProfileForSession.error && !accountUsername && (
            <>
              <Text style={styles.description}>
                This account has no username yet. Set one to sign in with a username next time.
              </Text>
              <TextInput
                accessibilityLabel="Choose a username"
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={20}
                onChangeText={setUsernameToClaim}
                placeholder="Username (3–20 letters, numbers, _)"
                placeholderTextColor="#96775f"
                style={styles.input}
                value={usernameToClaim}
              />
              <AccountButton
                label="Set username"
                disabled={busy || !isValidUsername(normalizeUsername(usernameToClaim))}
                onPress={() => void submitAccountUsername()}
              />
            </>
          )}
          {!accountProfileForSession && <Text style={styles.description}>Checking account username…</Text>}
          {accountProfileForSession?.error && (
            <Text style={styles.description}>Account username details could not be loaded.</Text>
          )}
          <Text accessibilityLiveRegion="polite" style={styles.status}>
            {syncMessage || 'Preparing account progress…'}
          </Text>
          {(syncStatus === 'offline' || syncStatus === 'error') && (
            <AccountButton label="Retry account progress save" disabled={busy || !online} onPress={retrySync} />
          )}
          {isTestingAccount && (
            <>
              <AccountButton
                label="Add 10,000 coins and 10,000 gems"
                disabled={busy || syncStatus !== 'synced'}
                onPress={() => grantTestingCurrency(10000, 10000)}
              />
              <Text style={styles.description}>
                Testing account: each press adds 10,000 coins and 10,000 gems to this account.
              </Text>
            </>
          )}
          {onContinue && (
            <AccountButton
              label="Continue to garden"
              disabled={busy || syncStatus !== 'synced'}
              onPress={onContinue}
            />
          )}
          <AccountButton
            label="Sign out"
            disabled={busy || syncStatus !== 'synced'}
            onPress={() => void signOut()}
          />
          {syncStatus !== 'synced' && (
            <Text style={styles.description}>Reconnect and sync before signing out.</Text>
          )}
        </>
      )}
      {busy && <ActivityIndicator color="#8b5135" />}
      {!!authNotice && (
        <Text accessibilityLiveRegion="polite" style={styles.status}>
          {authNotice}
        </Text>
      )}
      {!!authError && <Text accessibilityRole="alert" style={styles.error}>{authError}</Text>}
    </View>
  );
}

function AccountButton({
  label,
  disabled,
  onPress,
}: {
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[styles.button, disabled && styles.disabledButton]}
    >
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#ead4b5' },
  loading: { marginTop: 12, alignItems: 'center', gap: 8 },
  heading: { color: '#573722', fontSize: 18, fontWeight: '800', marginBottom: 6 },
  description: { color: '#63452f', fontSize: 13, lineHeight: 18, marginBottom: 8 },
  input: {
    minHeight: 42,
    marginVertical: 4,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#c29a74',
    borderRadius: 10,
    color: '#573722',
    backgroundColor: '#fffaf1',
    fontSize: 14,
  },
  modeButton: { minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  modeText: { color: '#754a32', fontSize: 13, fontWeight: '700', textDecorationLine: 'underline' },
  status: { color: '#573722', fontSize: 13, lineHeight: 18, marginBottom: 8 },
  error: { color: '#9e3025', fontSize: 13, lineHeight: 18, marginTop: 8 },
  button: {
    minHeight: 40,
    marginVertical: 4,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#8b5135',
    borderRadius: 12,
    backgroundColor: '#f6d8ad',
  },
  disabledButton: { opacity: 0.55 },
  buttonText: { color: '#573722', fontSize: 14, fontWeight: '800', textAlign: 'center' },
});
