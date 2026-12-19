const {
  DEFAULT_STEP_GOAL,
  getLocalMidnightIso,
  toHealthConnectLocalDate,
  validateStepGoal,
} = require('../utils/stepTracking');
const {isValidDate} = require('../utils/trainingAnalytics');

const STEP_READ_PERMISSION = {accessType: 'read', recordType: 'Steps'};

const hasStepReadPermission = permissions => Array.isArray(permissions) &&
  permissions.some(permission =>
    permission &&
    permission.accessType === 'read' &&
    permission.recordType === 'Steps'
  );

const createHealthConnectService = api => {
  const checkAvailability = async () => {
    const sdkStatus = await api.getSdkStatus();
    if (sdkStatus === api.SdkAvailabilityStatus.SDK_UNAVAILABLE) {
      return {status: 'unavailable', message: 'Health Connect is not available on this Android device.'};
    }
    if (sdkStatus === api.SdkAvailabilityStatus.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) {
      return {status: 'update-required', message: 'Install or update Health Connect, then try again.'};
    }
    if (sdkStatus !== api.SdkAvailabilityStatus.SDK_AVAILABLE) {
      return {status: 'unavailable', message: 'Health Connect is unavailable right now.'};
    }
    const initialized = await api.initialize();
    if (!initialized) {
      return {status: 'unavailable', message: 'Could not initialize Health Connect.'};
    }
    const permissions = await api.getGrantedPermissions();
    return hasStepReadPermission(permissions)
      ? {status: 'connected', message: null}
      : {status: 'permission-required', message: 'Connect Health Connect to read step totals.'};
  };

  const connect = async () => {
    const availability = await checkAvailability();
    if (availability.status === 'unavailable' || availability.status === 'update-required') {
      return availability;
    }
    const granted = await api.requestPermission([STEP_READ_PERMISSION]);
    if (!hasStepReadPermission(granted)) {
      const current = await api.getGrantedPermissions();
      if (!hasStepReadPermission(current)) {
        return {status: 'permission-denied', message: 'Step permission was not granted. You can try again in Health Connect settings.'};
      }
    }
    const current = await api.getGrantedPermissions();
    return hasStepReadPermission(current)
      ? {status: 'connected', message: null}
      : {status: 'permission-denied', message: 'Step permission was not granted. You can try again in Health Connect settings.'};
  };

  const readAllStepRecords = async timeRangeFilter => {
    const records = [];
    let pageToken;
    const usedTokens = new Set();
    do {
      const result = await api.readRecords('Steps', {
        timeRangeFilter,
        pageSize: 1000,
        ...(pageToken ? {pageToken} : {}),
      });
      if (Array.isArray(result && result.records)) records.push(...result.records);
      pageToken = result && result.pageToken;
      if (pageToken) {
        if (usedTokens.has(pageToken)) throw new Error('Health Connect repeated a step-history page.');
        usedTokens.add(pageToken);
      }
    } while (pageToken);
    return records;
  };

  const syncDailyTotals = async ({startDate, endDate, now = new Date(), goal = DEFAULT_STEP_GOAL}) => {
    if (!isValidDate(startDate) || !isValidDate(endDate) || startDate > endDate) {
      throw new Error('The step history date range is invalid.');
    }
    const validatedGoal = validateStepGoal(goal);
    if (!validatedGoal) throw new Error('The daily step goal is invalid.');

    const availability = await checkAvailability();
    if (availability.status !== 'connected') return {...availability, records: []};

    const startTime = getLocalMidnightIso(startDate);
    const endTime = now instanceof Date ? now.toISOString() : new Date(now).toISOString();
    const timeRangeFilter = {operator: 'between', startTime, endTime};
    const [buckets, sourceRecords] = await Promise.all([
      api.aggregateGroupByPeriod({
        recordType: 'Steps',
        timeRangeFilter,
        timeRangeSlicer: {period: 'DAYS', length: 1},
      }),
      readAllStepRecords(timeRangeFilter),
    ]);

    const verifiedDates = new Set();
    const unverifiedDates = new Set();
    const manualDates = new Set();
    sourceRecords.forEach(record => {
      const date = toHealthConnectLocalDate(
        record && record.startTime,
        record && (record.startZoneOffset || record.zoneOffset)
      );
      if (!date) return;
      const method = record && record.metadata && record.metadata.recordingMethod;
      if (method === api.RecordingMethod.RECORDING_METHOD_MANUAL_ENTRY) {
        manualDates.add(date);
      } else if (
        method === api.RecordingMethod.RECORDING_METHOD_AUTOMATICALLY_RECORDED ||
        method === api.RecordingMethod.RECORDING_METHOD_ACTIVELY_RECORDED
      ) {
        verifiedDates.add(date);
      } else {
        unverifiedDates.add(date);
      }
    });

    const syncedAt = (now instanceof Date ? now : new Date(now)).toISOString();
    const byDate = new Map();
    (Array.isArray(buckets) ? buckets : []).forEach(bucket => {
      const date = toHealthConnectLocalDate(
        bucket && bucket.startTime,
        bucket && bucket.zoneOffset
      );
      const steps = bucket && bucket.result && bucket.result.COUNT_TOTAL;
      if (
        !date ||
        date < startDate ||
        date > endDate ||
        !Number.isSafeInteger(steps) ||
        steps < 0
      ) return;
      byDate.set(date, {
        date,
        steps,
        goalAtSync: validatedGoal,
        source: 'health-connect',
        syncedAt,
        rewardEligible: steps > 0 &&
          verifiedDates.has(date) &&
          !manualDates.has(date) &&
          !unverifiedDates.has(date),
      });
    });

    return {status: 'connected', message: null, records: [...byDate.values()]};
  };

  return {checkAvailability, connect, syncDailyTotals};
};

module.exports = {
  STEP_READ_PERMISSION,
  createHealthConnectService,
  hasStepReadPermission,
};
