const assert = require('node:assert/strict');
const test = require('node:test');
const {createHealthConnectService, STEP_READ_PERMISSION} = require('./healthConnect');

const method = {
  RECORDING_METHOD_UNKNOWN: 0,
  RECORDING_METHOD_ACTIVELY_RECORDED: 1,
  RECORDING_METHOD_AUTOMATICALLY_RECORDED: 2,
  RECORDING_METHOD_MANUAL_ENTRY: 3,
};
const available = {
  SdkAvailabilityStatus: {
    SDK_UNAVAILABLE: 1,
    SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED: 2,
    SDK_AVAILABLE: 3,
  },
  RecordingMethod: method,
  getSdkStatus: async () => 3,
  initialize: async () => true,
  getGrantedPermissions: async () => [STEP_READ_PERMISSION],
  requestPermission: async () => [STEP_READ_PERMISSION],
  aggregateGroupByPeriod: async () => [],
  readRecords: async () => ({records: []}),
};

test('Health Connect availability distinguishes missing SDK, provider update and initialization errors', async () => {
  const unavailable = createHealthConnectService({
    ...available,
    getSdkStatus: async () => 1,
  });
  assert.equal((await unavailable.checkAvailability()).status, 'unavailable');

  const updateRequired = createHealthConnectService({
    ...available,
    getSdkStatus: async () => 2,
  });
  assert.equal((await updateRequired.checkAvailability()).status, 'update-required');

  const failedInitialization = createHealthConnectService({
    ...available,
    initialize: async () => false,
  });
  assert.equal((await failedInitialization.checkAvailability()).status, 'unavailable');
});

test('missing permissions are reported and denied requests do not read records', async () => {
  let recordReads = 0;
  const service = createHealthConnectService({
    ...available,
    getGrantedPermissions: async () => [],
    requestPermission: async () => [],
    readRecords: async () => {
      recordReads++;
      return {records: []};
    },
  });

  assert.equal((await service.checkAvailability()).status, 'permission-required');
  assert.equal((await service.connect()).status, 'permission-denied');
  const sync = await service.syncDailyTotals({
    startDate: '2026-12-01',
    endDate: '2026-12-18',
    now: new Date('2026-12-18T12:00:00.000Z'),
  });
  assert.equal(sync.status, 'permission-required');
  assert.deepEqual(sync.records, []);
  assert.equal(recordReads, 0);
});

test('daily totals sync only valid Health Connect buckets and exclude manual or unknown sources from rewards', async () => {
  const service = createHealthConnectService({
    ...available,
    aggregateGroupByPeriod: async () => [
      {startTime: '2026-12-16T00:00:00.000Z', zoneOffset: '+00:00', result: {COUNT_TOTAL: 4000}},
      {startTime: '2026-12-17T00:00:00.000Z', zoneOffset: '+00:00', result: {COUNT_TOTAL: 8000}},
      {startTime: '2026-12-18T00:00:00.000Z', zoneOffset: '+00:00', result: {COUNT_TOTAL: 12500}},
      {startTime: '2026-12-19T00:00:00.000Z', zoneOffset: '+00:00', result: {COUNT_TOTAL: 4000}},
      {startTime: '2026-12-18T00:00:00.000Z', zoneOffset: '+00:00', result: {COUNT_TOTAL: Infinity}},
    ],
    readRecords: async () => ({
      records: [
        {
          startTime: '2026-12-16T08:00:00.000Z',
          startZoneOffset: '+00:00',
          metadata: {recordingMethod: method.RECORDING_METHOD_UNKNOWN},
        },
        {
          startTime: '2026-12-17T08:00:00.000Z',
          startZoneOffset: '+00:00',
          metadata: {recordingMethod: method.RECORDING_METHOD_AUTOMATICALLY_RECORDED},
        },
        {
          startTime: '2026-12-18T08:00:00.000Z',
          startZoneOffset: '+00:00',
          metadata: {recordingMethod: method.RECORDING_METHOD_ACTIVELY_RECORDED},
        },
        {
          startTime: '2026-12-18T09:00:00.000Z',
          startZoneOffset: '+00:00',
          metadata: {recordingMethod: method.RECORDING_METHOD_MANUAL_ENTRY},
        },
      ],
    }),
  });

  const result = await service.syncDailyTotals({
    startDate: '2026-12-16',
    endDate: '2026-12-18',
    now: new Date('2026-12-18T22:00:00.000Z'),
    goal: 9000,
  });

  assert.equal(result.status, 'connected');
  assert.equal(result.records.length, 3);
  assert.deepEqual(result.records.map(record => [record.date, record.steps, record.rewardEligible]), [
    ['2026-12-16', 4000, false],
    ['2026-12-17', 8000, true],
    ['2026-12-18', 12500, false],
  ]);
  assert.ok(result.records.every(record => record.goalAtSync === 9000));
});

test('pagination collects all pages and rejects a repeated token instead of looping forever', async () => {
  let calls = 0;
  const service = createHealthConnectService({
    ...available,
    readRecords: async (_type, options) => {
      calls++;
      if (!options.pageToken) return {records: [{startTime: '2026-12-18T08:00:00.000Z', metadata: {recordingMethod: 2}}], pageToken: 'next'};
      return {records: [{startTime: '2026-12-18T09:00:00.000Z', metadata: {recordingMethod: 1}}]};
    },
    aggregateGroupByPeriod: async () => [
      {startTime: '2026-12-18T00:00:00.000Z', zoneOffset: '+00:00', result: {COUNT_TOTAL: 10000}},
    ],
  });
  const result = await service.syncDailyTotals({
    startDate: '2026-12-18',
    endDate: '2026-12-18',
    now: new Date('2026-12-18T22:00:00.000Z'),
  });
  assert.equal(calls, 2);
  assert.equal(result.records[0].rewardEligible, true);

  const repeatedToken = createHealthConnectService({
    ...available,
    readRecords: async () => ({records: [], pageToken: 'same'}),
  });
  await assert.rejects(repeatedToken.syncDailyTotals({
    startDate: '2026-12-18',
    endDate: '2026-12-18',
    now: new Date('2026-12-18T22:00:00.000Z'),
  }), /repeated a step-history page/);
});

test('invalid date ranges and goals fail explicitly', async () => {
  const service = createHealthConnectService(available);
  await assert.rejects(service.syncDailyTotals({
    startDate: '2026-12-19',
    endDate: '2026-12-18',
  }), /date range is invalid/);
  await assert.rejects(service.syncDailyTotals({
    startDate: '2026-12-18',
    endDate: '2026-12-18',
    goal: Infinity,
  }), /daily step goal is invalid/);
});
