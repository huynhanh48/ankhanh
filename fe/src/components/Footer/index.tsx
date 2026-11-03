import { createStyles } from 'antd-style';
import React from 'react';

const useStyles = createStyles(({ token }) => ({
  footer: {
    background: 'transparent',
    color: token.colorTextDescription,
    fontSize: token.fontSizeSM,
    padding: '16px 24px',
    textAlign: 'center',
  },
}));

const Footer: React.FC = () => {
  const { styles } = useStyles();
  return (
    <footer className={styles.footer}>
      © {new Date().getFullYear()} An Khánh Logistics
    </footer>
  );
};

export default Footer;
