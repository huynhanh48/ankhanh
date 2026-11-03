import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockReplace = vi.fn();
const mockHistory = {
  location: {
    pathname: '/van-hanh',
    search: '',
    hash: '',
  },
  replace: mockReplace,
};
const mockGetAccessToken = vi.fn();
const mockGetCurrentUser = vi.fn();
const mockClearAuthTokens = vi.fn();

vi.mock('@umijs/max', () => ({
  history: mockHistory,
  Link: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock('@/services/ankhanh/api', () => ({
  clearAuthTokens: mockClearAuthTokens,
  getAccessToken: mockGetAccessToken,
  getCurrentUser: mockGetCurrentUser,
}));

vi.mock('@/components', () => ({
  AvatarDropdown: () => null,
  ErrorBoundary: ({ children }: { children: React.ReactNode }) => children,
  Footer: () => null,
  OfflineBanner: () => null,
}));

vi.mock('./requestErrorConfig', () => ({
  errorConfig: {},
}));

vi.mock('../config/defaultSettings', () => ({
  default: { navTheme: 'light' },
}));

describe('app getInitialState', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHistory.location = {
      pathname: '/van-hanh',
      search: '',
      hash: '',
    };
  });

  it('loads the signed-in user from the backend when an access token exists', async () => {
    const user = {
      id: 'user-id',
      email: 'ops@example.com',
      status: 'ACTIVE',
      roles: [],
      permissions: [],
    };
    mockGetAccessToken.mockReturnValue('access-token');
    mockGetCurrentUser.mockResolvedValue(user);

    const { getInitialState } = await import('./app');
    const state = await getInitialState();

    expect(mockGetCurrentUser).toHaveBeenCalledOnce();
    expect(state.currentUser).toEqual(user);
    expect(state.fetchUserInfo).toBeDefined();
  });

  it('redirects to login when the current user cannot be loaded', async () => {
    mockGetAccessToken.mockReturnValue('expired-token');
    mockGetCurrentUser.mockRejectedValue(new Error('Unauthorized'));

    const { getInitialState } = await import('./app');
    const state = await getInitialState();

    expect(mockReplace).toHaveBeenCalledWith(
      expect.stringContaining('/user/login?redirect='),
    );
    expect(state.currentUser).toBeUndefined();
  });

  it('does not request the current user without a stored access token', async () => {
    mockGetAccessToken.mockReturnValue(null);

    const { getInitialState } = await import('./app');
    const state = await getInitialState();

    expect(mockGetCurrentUser).not.toHaveBeenCalled();
    expect(state.currentUser).toBeUndefined();
  });

  it('does not request the current user on the login page', async () => {
    mockHistory.location = {
      pathname: '/user/login',
      search: '',
      hash: '',
    };
    mockGetAccessToken.mockReturnValue('access-token');

    const { getInitialState } = await import('./app');
    const state = await getInitialState();

    expect(mockGetCurrentUser).not.toHaveBeenCalled();
    expect(state.currentUser).toBeUndefined();
  });

  it('keeps public tracking pages accessible without an access token', async () => {
    mockHistory.location = {
      pathname: '/track/SHP-12345678',
      search: '',
      hash: '',
    };
    mockGetAccessToken.mockReturnValue(null);

    const { getInitialState } = await import('./app');
    const state = await getInitialState();

    expect(mockGetCurrentUser).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
    expect(state.currentUser).toBeUndefined();
  });
});
