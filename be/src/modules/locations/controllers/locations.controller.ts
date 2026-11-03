import type { NextFunction, Request, Response } from "express";
import {
  placeAutocompleteQueryDto,
  placeDetailQueryDto,
  placeReverseQueryDto,
  provinceParamsDto,
  resolveQueryDto,
  wardParamsDto,
  wardQueryDto,
} from "../dtos/locations.dto.js";
import { AddressDataService } from "../address-data.service.js";
import { PlaceSearchService } from "../place-search.service.js";

export class LocationsController {
  constructor(
    private readonly service: AddressDataService,
    private readonly placeSearch: PlaceSearchService = new PlaceSearchService(),
  ) {}

  listProvinces = async (_request: Request, response: Response, next: NextFunction) => {
    try {
      response.json({ data: await this.service.listProvinces() });
    } catch (error) {
      next(error);
    }
  };

  listWards = async (request: Request, response: Response, next: NextFunction) => {
    try {
      const { provinceCode } = provinceParamsDto.parse(request.params);
      response.json({ data: await this.service.listWards(provinceCode, wardQueryDto.parse(request.query)) });
    } catch (error) {
      next(error);
    }
  };

  resolve = async (request: Request, response: Response, next: NextFunction) => {
    try {
      const { provinceCode, wardCode } = resolveQueryDto.parse(request.query);
      response.json({ data: await this.service.resolve(provinceCode, wardCode) });
    } catch (error) {
      next(error);
    }
  };

  getWard = async (request: Request, response: Response, next: NextFunction) => {
    try {
      const { provinceCode, wardCode } = wardParamsDto.parse(request.params);
      response.json({ data: await this.service.resolve(provinceCode, wardCode) });
    } catch (error) {
      next(error);
    }
  };

  refresh = async (_request: Request, response: Response, next: NextFunction) => {
    try {
      response.json({ data: await this.service.refresh() });
    } catch (error) {
      next(error);
    }
  };

  autocomplete = async (request: Request, response: Response, next: NextFunction) => {
    try {
      const { input } = placeAutocompleteQueryDto.parse(request.query);
      response.json({ data: await this.placeSearch.autocomplete(input) });
    } catch (error) {
      next(error);
    }
  };

  placeDetail = async (request: Request, response: Response, next: NextFunction) => {
    try {
      const { placeId } = placeDetailQueryDto.parse(request.query);
      response.json({ data: await this.placeSearch.getPlaceDetail(placeId) });
    } catch (error) {
      next(error);
    }
  };

  reverseGeocode = async (request: Request, response: Response, next: NextFunction) => {
    try {
      const { lat, lng } = placeReverseQueryDto.parse(request.query);
      response.json({ data: await this.placeSearch.reverseGeocode(lat, lng) });
    } catch (error) {
      next(error);
    }
  };
}

