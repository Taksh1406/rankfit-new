import AsyncStorage from '@react-native-async-storage/async-storage';
const storage = require('./rankfitStorage');

export default {
  load: () => storage.loadRankfit(AsyncStorage),
  save: state => storage.saveRankfit(AsyncStorage, state),
  export: (exportedAt, liveState) =>
    storage.createBackupExport(AsyncStorage, exportedAt, liveState),
};
