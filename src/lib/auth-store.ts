import { create } from 'zustand';

const TOKEN_KEY = 'swiftship_token';
const USER_KEY = 'swiftship_user_meta';

interface StoredUserMeta {
  userId: string;
  tenantId: string;
  name: string;
  companyName: string;
  walletBalance: number;
  role: string;
}

export interface AuthState extends StoredUserMeta {
  token: string | null;
  hydrated: boolean;
  login: (payload: {
    token: string;
    userId: string;
    tenantId: string;
    name: string;
    companyName: string;
    walletBalance?: number;
    role?: string;
  }) => void;
  logout: () => void;
  hydrate: () => void;
  updateWalletBalance: (balance: number) => void;
}

const emptyMeta: StoredUserMeta = {
  userId: '',
  tenantId: '',
  name: '',
  companyName: '',
  walletBalance: 0,
  role: 'MERCHANT',
};

function readInitialAuth(): { token: string | null; meta: StoredUserMeta } {
  try {
    const token = localStorage.getItem(TOKEN_KEY);
    const rawMeta = localStorage.getItem(USER_KEY);
    if (token && rawMeta) {
      const parsed = JSON.parse(rawMeta) as Partial<StoredUserMeta>;
      return {
        token,
        meta: {
          userId: String(parsed.userId ?? ''),
          tenantId: String(parsed.tenantId ?? ''),
          name: String(parsed.name ?? ''),
          companyName: String(parsed.companyName ?? ''),
          walletBalance: Number(parsed.walletBalance ?? 0),
          role: String(parsed.role ?? 'MERCHANT'),
        },
      };
    }
    return { token: token || null, meta: emptyMeta };
  } catch (e) {
    return { token: null, meta: emptyMeta };
  }
}

export const useAuth = create<AuthState>((set) => ({
  token: null,
  ...emptyMeta,
  hydrated: false,

  hydrate: () => {
    const { token, meta } = readInitialAuth();
    set({
      token,
      ...meta,
      hydrated: true,
    });
  },

  login: (payload) => {
    const meta: StoredUserMeta = {
      userId: String(payload.userId),
      tenantId: String(payload.tenantId),
      name: payload.name,
      companyName: payload.companyName,
      walletBalance: Number(payload.walletBalance ?? 0),
      role: payload.role ?? 'MERCHANT',
    };
    try {
      localStorage.setItem(TOKEN_KEY, payload.token);
      localStorage.setItem(USER_KEY, JSON.stringify(meta));
    } catch (e) {
      // Storage unavailable in private contexts
    }
    set({
      token: payload.token,
      ...meta,
      hydrated: true,
    });
  },

  logout: () => {
    try {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
    } catch (e) {
      // Ignore storage removal errors
    }
    set({
      token: null,
      ...emptyMeta,
      hydrated: true,
    });
  },

  updateWalletBalance: (balance: number) => {
    set((state) => {
      const next = {
        userId: state.userId,
        tenantId: state.tenantId,
        name: state.name,
        companyName: state.companyName,
        walletBalance: balance,
        role: state.role,
      };
      try {
        localStorage.setItem(USER_KEY, JSON.stringify(next));
      } catch (e) {
        // Ignore storage write errors
      }
      return { walletBalance: balance };
    });
  },
}));
