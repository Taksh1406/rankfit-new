const unsupported = {
  status: 'unsupported',
  message: 'Apple Health integration is not configured in this Expo app.',
};

module.exports = {
  checkAvailability: async () => unsupported,
  connect: async () => unsupported,
  syncDailyTotals: async () => ({...unsupported, records: []}),
};
