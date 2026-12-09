import { describe, expect, it, vi } from "vitest";
import { TrackingService } from "../../../src/modules/tracking/services/tracking.service.js";

const now = new Date("2026-11-03T01:00:00.000Z");
const event = (
  eventType: string,
  status = "AT_HUB",
  hub: { code: string; name: string } | null = { code: "HUB-A", name: "Hub A" },
  metadata: unknown = null,
) => ({
  eventType,
  status,
  occurredAt: now,
  hub,
  trip: null,
  metadata,
});

const packageAtHub = (overrides: Record<string, unknown> = {}) => ({
  trackingNumber: "PKG-1",
  status: "AT_HUB",
  updatedAt: now,
  currentHubId: "hub-a",
  currentHub: { code: "HUB-A", name: "Hub A" },
  currentTripId: null,
  tripPackages: [],
  events: [event("CREATED")],
  ...overrides,
});

const shipment = (packages: ReturnType<typeof packageAtHub>[], overrides: Record<string, unknown> = {}) => ({
  trackingNumber: "SHP-1",
  status: "IN_TRANSIT",
  createdAt: now,
  updatedAt: now,
  statusUpdates: [{
    id: "update-1",
    label: "Đã nhận đơn",
    description: "Private internal detail",
    occurredAt: now,
  }],
  packages,
  ...overrides,
});

const statusFor = async (packages: ReturnType<typeof packageAtHub>[]) => {
  const repository = {
    findShipment: vi.fn().mockResolvedValue(shipment(packages)),
    findPackage: vi.fn(),
  };
  return new TrackingService(repository as never).getStatus("SHP-1");
};

describe("TrackingService public package-aware status", () => {
  it("sums declared and derived m3 as exact strings for public tracking", async () => {
    const result = await statusFor([
      packageAtHub({ volumeCbm: "0.1" }),
      packageAtHub({ volumeCbm: null, lengthCm: "100", widthCm: "100", heightCm: "20" }),
    ]);
    expect(result.cargoDetails).toEqual({ packageCount: 2, volumeCbm: "0.3" });
  });
  it("keeps unknown aggregate volume unknown rather than displaying a partial total", async () => {
    const result = await statusFor([packageAtHub({ volumeCbm: "0.1" }), packageAtHub()]);
    expect(result.cargoDetails.volumeCbm).toBeNull();
  });
  it("summarizes a single package at a hub", async () => {
    const result = await statusFor([packageAtHub()]);
    expect(result).toMatchObject({
      type: "SHIPMENT",
      status: "AT_HUB",
      packageCount: 1,
      atHubCount: 1,
      deliveredCount: 0,
      packages: [{ trackingNumber: "PKG-1", status: "AT_HUB" }],
    });
  });

  it("summarizes multiple packages loaded on the same departed trip", async () => {
    const inTransit = (trackingNumber: string) => packageAtHub({
      trackingNumber,
      status: "IN_TRANSIT",
      currentHubId: null,
      currentHub: null,
      currentTripId: "trip-1",
      tripPackages: [{
        tripId: "trip-1",
        status: "LOADED",
        trip: { tripNumber: "TRP-1", status: "DEPARTED" },
      }],
      events: [event("DEPARTED", "IN_TRANSIT", { code: "HUB-A", name: "Hub A" })],
    });
    const result = await statusFor([inTransit("PKG-1"), inTransit("PKG-2")]);
    expect(result).toMatchObject({ status: "IN_TRANSIT", inTransitCount: 2, atHubCount: 0 });
  });

  it("summarizes packages assigned to different trips as mixed", async () => {
    const inTransit = (trackingNumber: string, tripId: string, tripNumber: string) => packageAtHub({
      trackingNumber,
      status: "IN_TRANSIT",
      currentHubId: null,
      currentHub: null,
      currentTripId: tripId,
      tripPackages: [{
        tripId,
        status: "LOADED",
        trip: { tripNumber, status: "DEPARTED" },
      }],
      events: [event("DEPARTED", "IN_TRANSIT")],
    });
    const result = await statusFor([
      inTransit("PKG-1", "trip-1", "TRP-1"),
      inTransit("PKG-2", "trip-2", "TRP-2"),
    ]);
    expect(result).toMatchObject({
      status: "MIXED",
      inTransitCount: 2,
      hasMixedLocations: true,
      hasMultipleTrips: true,
    });
  });

  it("summarizes packages held at different hubs as mixed", async () => {
    const result = await statusFor([
      packageAtHub(),
      packageAtHub({
        trackingNumber: "PKG-2",
        currentHubId: "hub-b",
        currentHub: { code: "HUB-B", name: "Hub B" },
        events: [event("RECEIVED", "RECEIVED", { code: "HUB-B", name: "Hub B" })],
      }),
    ]);
    expect(result).toMatchObject({
      status: "MIXED",
      atHubCount: 2,
      hasMixedLocations: true,
    });
  });

  it("shows a mixed state when one package is moving and another has been unloaded at a hub", async () => {
    const moving = packageAtHub({
      status: "IN_TRANSIT",
      currentHubId: null,
      currentHub: null,
      currentTripId: "trip-1",
      tripPackages: [{
        tripId: "trip-1",
        status: "LOADED",
        trip: { tripNumber: "TRP-1", status: "DEPARTED" },
      }],
      events: [event("DEPARTED", "IN_TRANSIT")],
    });
    const result = await statusFor([moving, packageAtHub({ trackingNumber: "PKG-2" })]);
    expect(result).toMatchObject({
      status: "MIXED",
      inTransitCount: 1,
      atHubCount: 1,
      hasMixedLocations: true,
    });
  });

  it("reports partial delivery without hiding the remaining package state", async () => {
    const delivered = packageAtHub({
      status: "DELIVERED",
      currentHubId: null,
      currentHub: null,
      events: [event("DELIVERED", "DELIVERED", null)],
    });
    const result = await statusFor([delivered, packageAtHub(), packageAtHub({ trackingNumber: "PKG-3" })]);
    expect(result).toMatchObject({
      status: "PARTIALLY_DELIVERED",
      deliveredCount: 1,
      packageCount: 3,
      atHubCount: 2,
    });
  });

  it("marks the shipment delivered only when every package has a delivery confirmation", async () => {
    const delivered = (trackingNumber: string) => packageAtHub({
      trackingNumber,
      status: "DELIVERED",
      currentHubId: null,
      currentHub: null,
      events: [event("DELIVERED", "DELIVERED", null)],
    });
    const result = await statusFor([delivered("PKG-1"), delivered("PKG-2")]);
    expect(result).toMatchObject({ status: "DELIVERED", deliveredCount: 2, packageCount: 2 });
  });

  it("does not accept a delivered package status without a delivery event as proof", async () => {
    const result = await statusFor([
      packageAtHub({
        status: "DELIVERED",
        currentHubId: null,
        currentHub: null,
        events: [event("UNLOADED", "AT_HUB")],
      }),
    ]);
    expect(result).toMatchObject({
      status: "DELIVERY_UNCONFIRMED",
      deliveredCount: 0,
    });
  });

  it("flags an exception on an individual package and in the shipment summary", async () => {
    const damaged = packageAtHub({
      status: "DAMAGED",
      events: [event("EXCEPTION", "DAMAGED")],
    });
    const result = await statusFor([damaged, packageAtHub({ trackingNumber: "PKG-2" })]);
    expect(result).toMatchObject({
      status: "MIXED",
      exceptionCount: 1,
      packages: expect.arrayContaining([expect.objectContaining({ hasException: true, status: "DAMAGED" })]),
    });
  });

  it("does not interpret a planned package as in transit", async () => {
    const planned = packageAtHub({
      tripPackages: [{
        tripId: "trip-1",
        status: "PLANNED",
        trip: { tripNumber: "TRP-1", status: "PLANNED" },
      }],
    });
    const result = await statusFor([planned]);
    expect(result).toMatchObject({ status: "AT_HUB", inTransitCount: 0, atHubCount: 1 });
  });

  it("does not interpret a loaded package as in transit before trip departure", async () => {
    const loading = packageAtHub({
      status: "IN_TRANSIT",
      currentHubId: null,
      currentHub: null,
      currentTripId: "trip-1",
      tripPackages: [{
        tripId: "trip-1",
        status: "LOADED",
        trip: { tripNumber: "TRP-1", status: "LOADING" },
      }],
      events: [event("LOADED", "IN_TRANSIT")],
    });
    const result = await statusFor([loading]);
    expect(result).toMatchObject({ status: "LOADED", inTransitCount: 0, atHubCount: 0 });
  });

  it("does not claim a package is at its destination until it is unloaded", async () => {
    const arrived = packageAtHub({
      status: "IN_TRANSIT",
      currentHubId: null,
      currentHub: null,
      currentTripId: "trip-1",
      tripPackages: [{
        tripId: "trip-1",
        status: "LOADED",
        trip: { tripNumber: "TRP-1", status: "ARRIVED" },
      }],
      events: [event("DEPARTED", "IN_TRANSIT")],
    });
    const result = await statusFor([arrived]);
    expect(result).toMatchObject({
      status: "ARRIVED_AWAITING_UNLOAD",
      inTransitCount: 0,
      atHubCount: 0,
      packages: [{
        lastConfirmedLocation: { hub: { code: "HUB-A" } },
      }],
    });
  });

  it("returns an explicit waiting state for a shipment without packages", async () => {
    const result = await statusFor([]);
    expect(result).toMatchObject({
      status: "AWAITING_PACKAGES",
      packageCount: 0,
      deliveredCount: 0,
      packages: [],
    });
  });

  it("does not expose customer details, GPS coordinates, driver data, or POD", async () => {
    const repository = {
      findShipment: vi.fn().mockResolvedValue(shipment([
        packageAtHub({
          events: [event("DELIVERED", "DELIVERED", null, {
            proofOfDelivery: { recipientName: "Nguyen Van A", note: "signed" },
          })],
        }),
      ], {
        statusUpdates: [{
          id: "update-1",
          label: "Đã nhận đơn",
          description: "Private internal detail",
          occurredAt: now,
        }],
      })),
      findPackage: vi.fn(),
    };
    const result = await new TrackingService(repository as never).getStatus("SHP-1");
    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain("recipientName");
    expect(serialized).not.toContain("Nguyen Van A");
    expect(serialized).not.toContain("Private internal detail");
    expect(serialized).not.toMatch(/latitude|longitude|headingDeg|speedKph|sharedById|phone|address/i);
  });

  it("omits internal status-update descriptions when tracking an individual package", async () => {
    const privateUpdate = {
      id: "update-1",
      label: "Đã nhận đơn",
      description: "Private internal detail",
      occurredAt: now,
    };
    const parentShipment = shipment([], { statusUpdates: [privateUpdate] });
    const repository = {
      findShipment: vi.fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(parentShipment),
      findPackage: vi.fn().mockResolvedValue({
        ...packageAtHub(),
        createdAt: now,
        shipment: {
          trackingNumber: "SHP-1",
          status: "IN_TRANSIT",
          statusUpdates: [privateUpdate],
        },
      }),
    };

    const result = await new TrackingService(repository as never).getStatus("PKG-1");

    expect(JSON.stringify(result)).not.toContain("Private internal detail");
    expect(result.shipment?.statusUpdates).toEqual([
      { id: "update-1", label: "Đã nhận đơn", occurredAt: now },
    ]);
  });

  it("returns an immutable per-package timeline with its confirmed trip and hub references", async () => {
    const packageRecord = packageAtHub({
      currentHubId: null,
      currentHub: null,
      currentTripId: "trip-1",
      status: "IN_TRANSIT",
      tripPackages: [{
        tripId: "trip-1",
        status: "LOADED",
        trip: { tripNumber: "TRP-1", status: "DEPARTED" },
      }],
      events: [
        { ...event("DEPARTED", "IN_TRANSIT"), trip: { tripNumber: "TRP-1" } },
        event("LOADED", "IN_TRANSIT"),
      ],
    });
    const repository = {
      findShipment: vi.fn().mockResolvedValue(null),
      findPackage: vi.fn().mockResolvedValue({
        ...packageRecord,
        createdAt: now,
        shipment: { trackingNumber: "SHP-1", status: "IN_TRANSIT", statusUpdates: [] },
      }),
    };
    repository.findShipment.mockImplementation(async (trackingNumber: string) =>
      trackingNumber === "SHP-1" ? shipment([packageRecord]) : null,
    );
    const result = await new TrackingService(repository as never).getStatus("PKG-1");
    expect(result).toMatchObject({
      type: "PACKAGE",
      status: "IN_TRANSIT",
      shipment: { trackingNumber: "SHP-1", status: "IN_TRANSIT" },
      currentTrip: { tripNumber: "TRP-1", status: "DEPARTED" },
      timeline: [
        { eventType: "LOADED", tripNumber: null },
        { eventType: "DEPARTED", tripNumber: "TRP-1" },
      ],
    });
  });

  it("validates a public QR tracking number without treating it as a UUID", async () => {
    const repository = {
      findShipmentByTrackingNumber: vi.fn().mockResolvedValue(null),
      findPackageByTrackingNumber: vi.fn().mockResolvedValue({ id: "package-1" }),
    };
    const service = new TrackingService(repository as never);
    await expect(service.ensureExists("PKG-1")).resolves.toBeUndefined();
    expect(repository.findShipmentByTrackingNumber).toHaveBeenCalledWith("PKG-1");
  });

  it("returns TRACKING_NOT_FOUND for an unknown code", async () => {
    const service = new TrackingService({
      findShipment: vi.fn().mockResolvedValue(null),
      findPackage: vi.fn().mockResolvedValue(null),
    } as never);
    await expect(service.getStatus("SHP-UNKNOWN")).rejects.toMatchObject({
      statusCode: 404,
      code: "TRACKING_NOT_FOUND",
    });
  });
});
