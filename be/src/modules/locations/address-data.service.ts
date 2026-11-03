import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { AppError } from "../../shared/errors/app-error.js";
import { logger } from "../../shared/logger/logger.js";

const SOURCE_URL = "https://provinces.open-api.vn/api/v2/?depth=2";
const upstreamCode = z.union([z.string(), z.number()]).transform((value) => String(value));
const upstreamSchema = z.array(z.object({
  code: upstreamCode,
  name: z.string().min(1),
  division_type: z.string().optional(),
  wards: z.array(z.object({ code: upstreamCode, name: z.string().min(1), division_type: z.string().optional() })).default([]),
}));
const cachedWardSchema = z.object({ code: z.string().min(1), name: z.string().min(1), divisionType: z.string().optional() });
const cachedProvinceSchema = z.object({
  code: z.string().min(1),
  name: z.string().min(1),
  divisionType: z.string().optional(),
  wards: z.array(cachedWardSchema),
});
const datasetSchema = z.object({
  generatedAt: z.string(),
  source: z.string(),
  provinces: z.array(cachedProvinceSchema).min(1),
});

export type AddressWard = z.infer<typeof cachedWardSchema>;
export type AddressProvince = z.infer<typeof cachedProvinceSchema>;
export type AddressDataset = z.infer<typeof datasetSchema>;

export interface WardQuery { search?: string; page: number; pageSize: number }

export class AddressDataService {
  private dataset?: AddressDataset;
  private loading?: Promise<AddressDataset>;
  private readonly dataPath = process.env.ADDRESS_DATA_PATH ?? path.resolve(process.cwd(), "data/vietnam-addresses.json");

  async listProvinces() {
    const dataset = await this.getDataset();
    const items = dataset.provinces
      .map((province) => ({ code: province.code, name: province.name, divisionType: province.divisionType, wardCount: province.wards.length }))
      .sort((left, right) => left.name.localeCompare(right.name, "vi"));
    return { generatedAt: dataset.generatedAt, source: dataset.source, items };
  }

  async listWards(provinceCode: string, query: WardQuery) {
    const dataset = await this.getDataset();
    const province = dataset.provinces.find((candidate) => candidate.code === provinceCode);
    if (!province) throw new AppError("Province not found", 404, "ADDRESS_NOT_FOUND");
    const needle = query.search?.toLocaleLowerCase("vi");
    const filtered = (needle ? province.wards.filter((ward) => ward.name.toLocaleLowerCase("vi").includes(needle)) : [...province.wards])
      .sort((left, right) => left.name.localeCompare(right.name, "vi"));
    const start = (query.page - 1) * query.pageSize;
    return {
      generatedAt: dataset.generatedAt,
      province: { code: province.code, name: province.name, divisionType: province.divisionType },
      items: filtered.slice(start, start + query.pageSize),
      total: filtered.length,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async resolve(provinceCode: string, wardCode: string) {
    const dataset = await this.getDataset();
    const province = dataset.provinces.find((candidate) => candidate.code === provinceCode);
    if (!province) throw new AppError("Province not found", 404, "ADDRESS_NOT_FOUND");
    const ward = province.wards.find((candidate) => candidate.code === wardCode);
    if (!ward) throw new AppError("Ward not found in province", 404, "ADDRESS_NOT_FOUND");
    return {
      province: { code: province.code, name: province.name, divisionType: province.divisionType },
      ward,
      fullAddress: `${ward.name}, ${province.name}`,
    };
  }

  async refresh() {
    this.dataset = await this.fetchAndSave();
    return this.listProvinces();
  }

  private async getDataset(): Promise<AddressDataset> {
    if (this.dataset) return this.dataset;
    if (!this.loading) {
      this.loading = this.loadDataset().then((dataset) => {
        this.dataset = dataset;
        return dataset;
      }).finally(() => { this.loading = undefined; });
    }
    return this.loading;
  }

  private async loadDataset(): Promise<AddressDataset> {
    try {
      return await this.readCache();
    } catch (error) {
      logger.warn({ err: error, path: this.dataPath }, "Address JSON cache unavailable or invalid; falling back to provinces.open-api.vn");
      return this.fetchAndSave();
    }
  }

  private async readCache(): Promise<AddressDataset> {
    const content = await readFile(this.dataPath, "utf8");
    return datasetSchema.parse(JSON.parse(content));
  }

  private async fetchAndSave(): Promise<AddressDataset> {
    let response: Response;
    try {
      response = await fetch(SOURCE_URL, { signal: AbortSignal.timeout(20_000) });
    } catch (error) {
      throw new AppError("Vietnam address data source is unavailable", 503, "ADDRESS_DATA_UNAVAILABLE", { cause: String(error) });
    }
    if (!response.ok) throw new AppError("Vietnam address data source returned an error", 503, "ADDRESS_DATA_UNAVAILABLE", { status: response.status });
    const raw = upstreamSchema.parse(await response.json());
    const dataset: AddressDataset = {
      generatedAt: new Date().toISOString(),
      source: SOURCE_URL,
      provinces: raw.map((province) => ({
        code: province.code,
        name: province.name,
        divisionType: province.division_type,
        wards: province.wards.map((ward) => ({ code: ward.code, name: ward.name, divisionType: ward.division_type })),
      })),
    };
    try {
      await mkdir(path.dirname(this.dataPath), { recursive: true });
      const temporary = `${this.dataPath}.tmp`;
      await writeFile(temporary, JSON.stringify(dataset), "utf8");
      await rename(temporary, this.dataPath);
    } catch (error) {
      logger.warn({ err: error, path: this.dataPath }, "Could not persist Vietnam address JSON; serving fetched data in memory");
    }
    return dataset;
  }
}
