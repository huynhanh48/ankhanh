import { Prisma } from "@prisma/client";

type Measurements = {
  volumeCbm?: Prisma.Decimal | string | null;
  lengthCm?: Prisma.Decimal | string | null;
  widthCm?: Prisma.Decimal | string | null;
  heightCm?: Prisma.Decimal | string | null;
};

/** Declared volume wins; dimensions remain independent measurements, in centimetres. */
export function packageVolumeCbm(value: Measurements): Prisma.Decimal | null {
  if (value.volumeCbm != null) return new Prisma.Decimal(value.volumeCbm);
  if (value.lengthCm == null || value.widthCm == null || value.heightCm == null) return null;
  return new Prisma.Decimal(value.lengthCm).mul(value.widthCm).mul(value.heightCm).div(1_000_000);
}
