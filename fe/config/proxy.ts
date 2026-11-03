/**
 * @name 代理的配置
 * @see 在生产环境 代理是无法生效的，所以这里没有生产环境的配置
 * -------------------------------
 * The agent cannot take effect in the production environment
 * so there is no configuration of the production environment
 * For details, please see
 * https://pro.ant.design/docs/deploy
 *
 * @doc https://umijs.org/docs/guides/proxy
 */
const backendTarget = process.env.API_PROXY_TARGET || 'http://localhost:3000';
const backendProxy = {
  '/api': {
    target: backendTarget,
    changeOrigin: true,
  },
  // Live GPS stream (Socket.IO) runs on the same Backend instance as the API.
  '/socket.io': {
    target: backendTarget,
    changeOrigin: true,
    ws: true,
  },
};

export default {
  dev: backendProxy,
  test: backendProxy,
};
