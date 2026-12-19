const unsupported = {
  status: 'unsupported',
  message: 'Step tracking is unavailable on web. Connect Health Connect in the Android app.',
};

module.exports = {
  checkAvailability: async () => unsupported,
  connect: async () => unsupported,
  syncDailyTotals: async () => ({...unsupported, records: []}),
};
