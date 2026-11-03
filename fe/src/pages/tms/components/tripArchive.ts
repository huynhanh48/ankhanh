/** Archiving is only offered for trips that already finished, matching the Backend rule. */
export const TRIP_ARCHIVE_HINT =
  'Chỉ lưu trữ được chuyến đã kết thúc (CLOSED/CANCELLED)';

export const isTripArchivable = (trip: { status: string }): boolean =>
  trip.status === 'CLOSED' || trip.status === 'CANCELLED';

/** Readable list of the trips the Backend skipped, e.g. "T001 (chưa kết thúc)". */
export const describeSkippedTrips = (
  skipped: Array<{ tripNumber: string; code: string }>,
): string =>
  skipped
    .map((item) =>
      item.code === 'NOT_FOUND'
        ? `${item.tripNumber} (không tìm thấy)`
        : `${item.tripNumber} (chưa kết thúc)`,
    )
    .join(', ');

/** The operator must type this word before permanent deletion is allowed. */
export const TRIP_PURGE_CONFIRM_WORD = 'XOA';

/** Why the Backend kept an archived trip on POST /trips/purge. */
export const TRIP_PURGE_SKIP_REASON: Record<string, string> = {
  TRIP_NOT_ARCHIVED: 'chưa vào lưu trữ',
  TRIP_NOT_ARCHIVABLE: 'chưa kết thúc',
  TRIP_HAS_DOCUMENTS: 'còn chứng từ (manifest/phiếu xuất chuyến)',
  TRIP_HAS_LOADED_PACKAGES: 'còn kiện đã xếp/dỡ',
  TRIP_HAS_POSITIONS: 'còn lịch sử GPS',
  NOT_FOUND: 'không tìm thấy',
};

/** Trip numbers are named only while the group stays short enough for one message line. */
const MAX_NAMED_SKIPPED_TRIPS = 5;

/** Groups the trips the Backend kept by reason, e.g. "2 chuyến còn lịch sử GPS (T-1, T-2)". */
export const describeSkippedPurges = (
  skipped: Array<{ tripNumber: string; code: string }>,
): string => {
  const numbersByCode = new Map<string, string[]>();
  for (const { tripNumber, code } of skipped) {
    const numbers = numbersByCode.get(code);
    if (numbers) numbers.push(tripNumber);
    else numbersByCode.set(code, [tripNumber]);
  }
  return [...numbersByCode]
    .map(([code, numbers]) => {
      const reason = TRIP_PURGE_SKIP_REASON[code] ?? code;
      const named =
        numbers.length <= MAX_NAMED_SKIPPED_TRIPS ? ` (${numbers.join(', ')})` : '';
      return `${numbers.length} chuyến ${reason}${named}`;
    })
    .join('; ');
};
