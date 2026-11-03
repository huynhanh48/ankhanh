import type { Request, Response, NextFunction } from 'express';
import { addUserHubDto, addUserRoleDto, createRoleDto, createUserDto, entityIdDto, listUsersQueryDto, loginDto, refreshDto, replaceRolePermissionsDto, updateRoleDto, userHubParamsDto } from '../dtos/iam.dto.js';
import { IamService } from '../services/iam.service.js';

const context = (req: Request) => ({ userId: req.auth?.userId, ipAddress: req.ip, userAgent: req.get('user-agent') });
const parse = <T>(schema: { parse(input: unknown): T }, value: unknown): T => schema.parse(value);

export class IamController {
  constructor(private readonly iam: IamService) {}
  login = async (req: Request, res: Response, next: NextFunction) => { try { res.status(200).json(await this.iam.login(parse(loginDto, req.body), context(req))); } catch (e) { next(e); } };
  refresh = async (req: Request, res: Response, next: NextFunction) => { try { res.json({ tokens: await this.iam.refresh(parse(refreshDto, req.body).refreshToken, context(req)) }); } catch (e) { next(e); } };
  logout = async (req: Request, res: Response, next: NextFunction) => { try { const token = req.body?.refreshToken; await this.iam.logout(typeof token === 'string' ? token : undefined, context(req)); res.status(204).end(); } catch (e) { next(e); } };
  me = async (req: Request, res: Response, next: NextFunction) => { try { res.json({ data: await this.iam.me(req.auth!.userId) }); } catch (e) { next(e); } };
  permissions = async (_req: Request, res: Response, next: NextFunction) => { try { res.json({ data: await this.iam.listPermissions() }); } catch (e) { next(e); } };
  listRoles = async (_req: Request, res: Response, next: NextFunction) => { try { res.json({ data: await this.iam.listRoles() }); } catch (e) { next(e); } };
  listUsers = async (req: Request, res: Response, next: NextFunction) => { try { res.json({ data: await this.iam.listUsers(parse(listUsersQueryDto, req.query)) }); } catch (e) { next(e); } };
  createUser = async (req: Request, res: Response, next: NextFunction) => { try { res.status(201).json({ data: await this.iam.createUser(parse(createUserDto, req.body), context(req)) }); } catch (e) { next(e); } };
  createRole = async (req: Request, res: Response, next: NextFunction) => { try { res.status(201).json({ data: await this.iam.createRole(parse(createRoleDto, req.body), context(req)) }); } catch (e) { next(e); } };
  updateRole = async (req: Request, res: Response, next: NextFunction) => { try { const { id } = parse(entityIdDto, req.params); res.json({ data: await this.iam.updateRole(id, parse(updateRoleDto, req.body), context(req)) }); } catch (e) { next(e); } };
  deleteRole = async (req: Request, res: Response, next: NextFunction) => { try { const { id } = parse(entityIdDto, req.params); await this.iam.deleteRole(id, context(req)); res.status(204).end(); } catch (e) { next(e); } };
  replaceRolePermissions = async (req: Request, res: Response, next: NextFunction) => { try { const { id } = parse(entityIdDto, req.params); const { permissionIds } = parse(replaceRolePermissionsDto, req.body); res.json({ data: await this.iam.replaceRolePermissions(id, permissionIds, context(req)) }); } catch (e) { next(e); } };
  addUserRole = async (req: Request, res: Response, next: NextFunction) => { try { const { id } = parse(entityIdDto, req.params); const { roleId } = parse(addUserRoleDto, req.body); await this.iam.addUserRole(id, roleId, context(req)); res.status(204).end(); } catch (e) { next(e); } };
  removeUserRole = async (req: Request, res: Response, next: NextFunction) => { try { const userId = parse(entityIdDto, req.params).id; const roleId = parse(entityIdDto, { id: req.params.roleId }).id; await this.iam.removeUserRole(userId, roleId, context(req)); res.status(204).end(); } catch (e) { next(e); } };
  listUserHubAccess = async (req: Request, res: Response, next: NextFunction) => { try { res.json({ data: await this.iam.listUserHubAccess(parse(entityIdDto, req.params).id) }); } catch (e) { next(e); } };
  addUserHubAccess = async (req: Request, res: Response, next: NextFunction) => { try { const userId = parse(entityIdDto, req.params).id; const { hubId } = parse(addUserHubDto, req.body); res.status(201).json({ data: await this.iam.addUserHubAccess(userId, hubId, context(req)) }); } catch (e) { next(e); } };
  removeUserHubAccess = async (req: Request, res: Response, next: NextFunction) => { try { const { id, hubId } = parse(userHubParamsDto, req.params); await this.iam.removeUserHubAccess(id, hubId, context(req)); res.status(204).end(); } catch (e) { next(e); } };
}
