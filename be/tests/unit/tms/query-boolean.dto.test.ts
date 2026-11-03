import { describe, expect, it } from "vitest";
import { listTripsQueryDto, queryBooleanDto } from "../../../src/modules/tms/dtos/tms.dto.js";

describe("query booleans", () => {
  it("reads the text spellings a URL can carry", () => {
    expect(queryBooleanDto.parse("true")).toBe(true);
    expect(queryBooleanDto.parse("false")).toBe(false);
    expect(queryBooleanDto.parse(true)).toBe(true);
    expect(queryBooleanDto.parse(false)).toBe(false);
  });

  it("defaults the trip list to the working list, never to the archived one", () => {
    expect(listTripsQueryDto.parse({}).archived).toBe(false);
    // The regression that made the working list show archived trips.
    expect(listTripsQueryDto.parse({ archived: "false" }).archived).toBe(false);
    expect(listTripsQueryDto.parse({ archived: "true" }).archived).toBe(true);
  });
});
