import { AppError } from "../../shared/errors/app-error.js";

export const omsNotFound = (message = "Resource not found") => new AppError(message, 404, "NOT_FOUND");
export const omsConflict = (message: string, code = "CONFLICT") => new AppError(message, 409, code);
export const omsValidation = (message: string, code = "VALIDATION_ERROR") => new AppError(message, 400, code);
export const omsForbidden = (message = "Hub access is required") => new AppError(message, 403, "HUB_ACCESS_DENIED");

export const omsUnavailable = (message: string, code: string) => new AppError(message, 503, code);
