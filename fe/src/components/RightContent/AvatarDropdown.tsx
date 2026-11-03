import { LogoutOutlined } from '@ant-design/icons';
import { history, useModel } from '@umijs/max';
import type { MenuProps } from 'antd';
import { App, Spin } from 'antd';
import React, { startTransition } from 'react';
import { logout } from '@/services/ankhanh/api';
import HeaderDropdown from '../HeaderDropdown';

type GlobalHeaderRightProps = {
  children?: React.ReactNode;
};

const menuItems: MenuProps['items'] = [
  {
    key: 'logout',
    icon: <LogoutOutlined />,
    label: 'Đăng xuất',
  },
];

export const AvatarDropdown: React.FC<GlobalHeaderRightProps> = ({
  children,
}) => {
  const { initialState, setInitialState } = useModel('@@initialState');
  const { message } = App.useApp();

  const onMenuClick: MenuProps['onClick'] = async () => {
    try {
      await logout();
    } catch {
      message.warning('Không thể thu hồi phiên trên máy chủ. Đã đăng xuất cục bộ.');
    } finally {
      startTransition(() => {
        setInitialState((state) => ({ ...state, currentUser: undefined }));
      });
      history.replace('/user/login');
    }
  };

  if (!initialState) return <Spin size="small" />;
  if (!initialState.currentUser) return <Spin size="small" />;

  return (
    <HeaderDropdown
      placement="bottomRight"
      menu={{ selectedKeys: [], onClick: onMenuClick, items: menuItems }}
      arrow
    >
      {children}
    </HeaderDropdown>
  );
};
