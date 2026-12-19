const unsupported = {
  status: 'unsupported',
  message: 'A supported health platform is not available on this device.',
};

module.exports = {
  checkAvailability: async () => unsupported,
  connect: async () => unsupported,
  syncDailyTotals: async () => ({...unsupported, records: []}),
};
