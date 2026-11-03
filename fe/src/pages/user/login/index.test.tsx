import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';

const mocks = vi.hoisted(() => ({
  history: {
    location: { search: '?redirect=%2Fdieu-phoi%2Floading%2Ftrip-123' },
    replace: vi.fn(),
  },
  login: vi.fn(),
  getCurrentUser: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));

vi.mock('@umijs/max', async () => {
  const React = await import('react');
  return {
    Helmet: () => null,
    history: mocks.history,
    useModel: () => {
      const [initialState, setInitialState] = React.useState<{
        currentUser?: { id: string };
      }>({});
      return { initialState, setInitialState };
    },
  };
});

vi.mock('@ant-design/icons', () => ({
  LockOutlined: () => null,
  UserOutlined: () => null,
}));

vi.mock('@ant-design/pro-components', () => {
  const ProFormText = Object.assign(() => null, { Password: () => null });
  return {
    LoginForm: ({
      children,
      onFinish,
    }: {
      children: React.ReactNode;
      onFinish: (values: {
        email: string;
        password: string;
      }) => Promise<boolean>;
    }) => (
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          await onFinish({ email: 'ops@example.com', password: 'password' });
        }}
      >
        <button type="submit">Đăng nhập</button>
        {children}
      </form>
    ),
    ProFormText,
  };
});

vi.mock('antd', () => ({
  App: {
    useApp: () => ({
      message: { success: mocks.success, error: mocks.error },
    }),
  },
  Typography: {
    Paragraph: ({ children }: { children: React.ReactNode }) => (
      <p>{children}</p>
    ),
  },
}));

vi.mock('@/services/ankhanh/api', () => ({
  clearAuthTokens: vi.fn(),
  getCurrentUser: mocks.getCurrentUser,
  login: mocks.login,
}));

import Login from './index';

describe('Login redirect', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.history.location.search =
      '?redirect=%2Fdieu-phoi%2Floading%2Ftrip-123';
    mocks.login.mockResolvedValue({});
    mocks.getCurrentUser.mockResolvedValue({ id: 'user-123' });
  });

  it('navigates to the requested page after the signed-in user is in app state', async () => {
    const screen = await render(<Login />);

    await screen.getByRole('button', { name: 'Đăng nhập' }).click();

    expect(mocks.history.replace).toHaveBeenCalledWith(
      '/dieu-phoi/loading/trip-123',
    );
    expect(mocks.getCurrentUser).toHaveBeenCalledOnce();
  });
});
