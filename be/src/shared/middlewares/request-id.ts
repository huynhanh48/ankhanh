import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";
declare global { namespace Express { interface Request { id: string; } } }
export const requestId: RequestHandler = (request, response, next) => { request.id = request.header("x-request-id") ?? randomUUID(); response.setHeader("x-request-id", request.id); next(); };
