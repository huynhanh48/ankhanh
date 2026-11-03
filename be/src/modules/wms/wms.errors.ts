import { AppError } from "../../shared/errors/app-error.js";
export const wmsNotFound = (message: string, code = "NOT_FOUND") => new AppError(message, 404, code);
export const wmsBadRequest = (message: string, code: string) => new AppError(message, 400, code);
export const wmsConflict = (message: string, code: string) => new AppError(message, 409, code);
export const wmsForbidden = () => new AppError("Active hub access is required", 403, "HUB_ACCESS_DENIED");
