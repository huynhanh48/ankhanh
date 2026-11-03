import { Router } from 'express';
import { IamController } from '../controllers/iam.controller.js';
import { authenticate, requirePermission } from '../policies/iam.policy.js';
import { IamService } from '../services/iam.service.js';
import { TokenService } from '../services/token.service.js';

export const buildIamRouter = (controller: IamController, tokens: TokenService, iam: IamService): Router => {
  const router = Router();
  const auth = authenticate(tokens, iam);
  router.post('/auth/login', controller.login);
  router.post('/auth/refresh', controller.refresh);
  router.post('/auth/logout', controller.logout);
  router.get('/me', auth, controller.me);
  router.get('/me/permissions', auth, controller.permissions);
  // Backward-compatible aliases. New clients should use /me and /me/permissions.
  router.get('/auth/me', auth, controller.me);
  router.get('/permissions', auth, requirePermission('iam.permission.read'), controller.permissions);
  router.get('/roles', auth, requirePermission('iam.role.read'), controller.listRoles);
  router.get('/users', auth, requirePermission('iam.user.read'), controller.listUsers);
  router.post('/users', auth, requirePermission('iam.user.create'), controller.createUser);
  router.post('/roles', auth, requirePermission('iam.role.create'), controller.createRole);
  router.patch('/roles/:id', auth, requirePermission('iam.role.update'), controller.updateRole);
  router.delete('/roles/:id', auth, requirePermission('iam.role.delete'), controller.deleteRole);
  router.put('/roles/:id/permissions', auth, requirePermission('iam.role.assign-permissions'), controller.replaceRolePermissions);
  router.post('/users/:id/roles', auth, requirePermission('iam.user.assign-role'), controller.addUserRole);
  router.delete('/users/:id/roles/:roleId', auth, requirePermission('iam.user.assign-role'), controller.removeUserRole);
  router.get('/users/:id/hubs', auth, requirePermission('iam.user.assign-hub'), controller.listUserHubAccess);
  router.post('/users/:id/hubs', auth, requirePermission('iam.user.assign-hub'), controller.addUserHubAccess);
  router.delete('/users/:id/hubs/:hubId', auth, requirePermission('iam.user.assign-hub'), controller.removeUserHubAccess);
  return router;
};
