export const normalizeNickname = (nickname: string) => nickname.trim();

export const isValidNickname = (nickname: string) =>
  /^[A-Za-z0-9][A-Za-z0-9 _-]{0,18}[A-Za-z0-9]$/.test(normalizeNickname(nickname));

export const normalizeUsername = (username: string) => username.trim();

export const isValidUsername = (username: string) =>
  /^[A-Za-z][A-Za-z0-9_]{2,19}$/.test(normalizeUsername(username));

// The signed-in profile with this username is the developer's testing account.
// It may bypass the launch maintenance gate and preview time-gated updates.
export const TESTING_ACCOUNT_USERNAME = 'BRAD001';

export const isTestingAccountUsername = (username: string | null | undefined) =>
  normalizeUsername(username ?? '').toLowerCase() ===
  TESTING_ACCOUNT_USERNAME.toLowerCase();
