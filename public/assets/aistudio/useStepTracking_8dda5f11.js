import {useCallback, useEffect, useRef, useState} from 'react';
import {AppState} from 'react-native';
import healthConnect from '../services/stepHealth';
const {getRecentStepStartDate} = require('../utils/stepTracking');
const {today} = require('../utils/dates');

export default function useStepTracking({
  ready,
  stepGoal,
  stepTrackingStartedOn,
  startStepTracking,
  syncStepRecords,
}) {
  const [status, setStatus] = useState('checking');
  const [message, setMessage] = useState('');
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const syncing = useRef(false);
  const mounted = useRef(false);
  const current = useRef({});
  useEffect(() => {
    current.current = {stepGoal, stepTrackingStartedOn, startStepTracking, syncStepRecords};
  }, [stepGoal, stepTrackingStartedOn, startStepTracking, syncStepRecords]);

  const runSync = useCallback(async requestPermission => {
    if (syncing.current) return;
    syncing.current = true;
    if (mounted.current) {
      setIsSyncing(true);
      setMessage('');
    }

    try {
      const connection = requestPermission
        ? await healthConnect.connect()
        : await healthConnect.checkAvailability();
      if (mounted.current) setStatus(connection.status);
      if (connection.status !== 'connected') {
        if (mounted.current) setMessage(connection.message || '');
        return;
      }

      const syncDate = today();
      if (!current.current.stepTrackingStartedOn) {
        current.current.startStepTracking(syncDate);
        current.current.stepTrackingStartedOn = syncDate;
      }
      const result = await healthConnect.syncDailyTotals({
        startDate: getRecentStepStartDate(syncDate, 30),
        endDate: syncDate,
        now: new Date(),
        goal: current.current.stepGoal,
      });
      if (result.status !== 'connected') {
        if (mounted.current) {
          setStatus(result.status);
          setMessage(result.message || '');
        }
        return;
      }
      current.current.syncStepRecords(result.records, syncDate);
      if (mounted.current) {
        setStatus('connected');
        setMessage('');
        setLastSyncedAt(new Date().toISOString());
      }
    } catch (error) {
      if (mounted.current) {
        setStatus('error');
        setMessage(error && error.message ? error.message : 'Could not sync steps from Health Connect.');
      }
    } finally {
      syncing.current = false;
      if (mounted.current) setIsSyncing(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!ready) return undefined;
    const initialSync = setTimeout(() => runSync(false), 0);
    const subscription = AppState.addEventListener('change', nextState => {
      if (nextState === 'active') runSync(false);
    });
    return () => {
      clearTimeout(initialSync);
      subscription.remove();
    };
  }, [ready, runSync]);

  return {
    status,
    message,
    isSyncing,
    lastSyncedAt,
    connectAndSync: () => runSync(true),
    syncNow: () => runSync(false),
  };
}
