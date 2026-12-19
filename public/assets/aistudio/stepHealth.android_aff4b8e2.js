const {createHealthConnectService} = require('./healthConnect');

let service;

const getService = () => {
  if (service) return service;
  try {
    service = createHealthConnectService(require('react-native-health-connect'));
    return service;
  } catch (_error) {
    throw new Error('Health Connect needs an Android development build. Rebuild the app after installing the native module.');
  }
};

module.exports = {
  checkAvailability: (...args) => getService().checkAvailability(...args),
  connect: (...args) => getService().connect(...args),
  syncDailyTotals: (...args) => getService().syncDailyTotals(...args),
};
