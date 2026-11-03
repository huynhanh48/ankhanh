import { LockOutlined, UserOutlined } from '@ant-design/icons';
import { LoginForm, ProFormText } from '@ant-design/pro-components';
import { Helmet, history, useModel } from '@umijs/max';
import { App, Typography } from 'antd';
import React, { useEffect, useState } from 'react';
import { clearAuthTokens, getCurrentUser, login } from '@/services/ankhanh/api';
import Settings from '../../../../config/defaultSettings';

const getSafeRedirectUrl = (redirect: string | null): string => {
  if (!redirect?.startsWith('/') || redirect.startsWith('//')) return '/';

  try {
    const parsed = new URL(redirect, window.location.origin);
    return parsed.origin === window.location.origin
      ? `${parsed.pathname}${parsed.search}${parsed.hash}`
      : '/';
  } catch {
    return '/';
  }
};

const Login: React.FC = () => {
  const { initialState, setInitialState } = useModel('@@initialState');
  const { message } = App.useApp();
  const [redirectAfterLogin, setRedirectAfterLogin] = useState<string>();

  useEffect(() => {
    if (redirectAfterLogin && initialState?.currentUser) {
      history.replace(redirectAfterLogin);
    }
  }, [initialState?.currentUser, redirectAfterLogin]);

  return (
    <>
      <Helmet>
        <title>Đăng nhập - {Settings.title}</title>
      </Helmet>
      <div
        style={{
          alignItems: 'center',
          background:
            'linear-gradient(135deg, #f3f7f4 0%, #e8f1ec 48%, #f8faf8 100%)',
          display: 'flex',
          justifyContent: 'center',
          minHeight: '100vh',
          padding: 24,
        }}
      >
        <LoginForm
          contentStyle={{ minWidth: 320, maxWidth: 420 }}
          logo={<img alt="An Khánh Logistics" src="/ankhanh-logo.svg" />}
          title="An Khánh Logistics"
          subTitle="Đăng nhập hệ thống quản lý vận hành"
          submitter={{
            searchConfig: { submitText: 'Đăng nhập' },
            submitButtonProps: { size: 'large', block: true },
          }}
          onFinish={async (values) => {
            try {
              const redirect = getSafeRedirectUrl(
                new URLSearchParams(history.location.search).get('redirect'),
              );
              await login(String(values.email), String(values.password));
              const currentUser = await getCurrentUser();
              setInitialState((state) => ({ ...state, currentUser }));
              setRedirectAfterLogin(redirect);
              message.success('Đăng nhập thành công.');
              return true;
            } catch {
              clearAuthTokens();
              message.error('Email hoặc mật khẩu không chính xác.');
              return false;
            }
          }}
        >
          <Typography.Paragraph
            type="secondary"
            style={{ marginBottom: 24, textAlign: 'center' }}
          >
            Sử dụng tài khoản được cấp để tiếp tục
          </Typography.Paragraph>
          <ProFormText
            name="email"
            fieldProps={{
              autoComplete: 'username',
              prefix: <UserOutlined />,
              size: 'large',
            }}
            placeholder="Địa chỉ email"
            rules={[
              { required: true, message: 'Vui lòng nhập địa chỉ email.' },
              { type: 'email', message: 'Địa chỉ email chưa hợp lệ.' },
            ]}
          />
          <ProFormText.Password
            name="password"
            fieldProps={{
              autoComplete: 'current-password',
              prefix: <LockOutlined />,
              size: 'large',
            }}
            placeholder="Mật khẩu"
            rules={[{ required: true, message: 'Vui lòng nhập mật khẩu.' }]}
          />
        </LoginForm>
      </div>
    </>
  );
};

export default Login;
