import { AppError } from "../../../shared/errors/app-error.js";
import { ReportRepository } from "../repositories/report.repository.js";

export class ReportService {
  constructor(private readonly repository: ReportRepository) {}
  async summary(fromInput?: string, toInput?: string) {
    const from = fromInput ? new Date(fromInput) : undefined;
    const to = toInput ? new Date(toInput) : undefined;
    if (from && to && from > to) throw new AppError("from must be before to", 400, "INVALID_DATE_RANGE");
    return this.repository.summary({ from, to });
  }
}
