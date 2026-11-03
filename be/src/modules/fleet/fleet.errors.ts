import { AppError } from "../../shared/errors/app-error.js";

export const fleetNotFound = (message: string) => new AppError(message, 404, "NOT_FOUND");
export const fleetConflict = (message: string, code = "CONFLICT") => new AppError(message, 409, code);
export const fleetValidation = (message: string) => new AppError(message, 400, "VALIDATION_ERROR");
