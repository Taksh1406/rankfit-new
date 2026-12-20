/**
 * RankFit Android Shell (drop-in replacement for App.js in your Expo project)
 *
 * Shows the FULL new RankFit web app (new UI, AI Instant Log, AI Meal Photos,
 * Voice Assist) inside your Android APK AND connects your existing native
 * Android Health Connect module (`./src/services/stepHealth`) automatically!
 *
 * Setup:
 *   1. Run: npx expo install react-native-webview
 *   2. Replace your Expo project's App.js with this file
 *   3. Check RANKFIT_URL below matches your published RankFit web link
 *   4. Rebuild your APK with EAS Build
 */
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  ActivityIndicator,
  AppState,
  BackHandler,
  PermissionsAndroid,
  Platform,
  SafeAreaView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {StatusBar} from 'expo-status-bar';
import {WebView} from 'react-native-webview';
import healthConnect from './src/services/stepHealth';

// Live Published RankFit URL:
const RANKFIT_URL = 'https://rankfit-1.ai.studio';

function formatLocalDate(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDateDaysAgo(daysAgo) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return formatLocalDate(d);
}

export default function App() {
  const webViewRef = useRef(null);
  const lastGoalRef = useRef(10000);
  const promptedOnceRef = useRef(false);
  const [canGoBack, setCanGoBack] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [hcStatus, setHcStatus] = useState('');

  const pushStepsToWebApp = useCallback(records => {
    if (!webViewRef.current || !Array.isArray(records) || records.length === 0) return;
    const payload = JSON.stringify(records);
    const js = `
      (function() {
        if (typeof window.rankfitReceiveHealthConnectSteps === 'function') {
          window.rankfitReceiveHealthConnectSteps(${payload});
        } else {
          window.__rankfitPendingHealthConnectSteps = ${payload};
          window.dispatchEvent(new CustomEvent('rankfit-health-connect-steps', {
            detail: { records: ${payload} }
          }));
        }
      })();
      true;
    `;
    webViewRef.current.injectJavaScript(js);
  }, []);

  const syncHealthConnect = useCallback(
    async (goal = lastGoalRef.current, promptIfNeeded = false) => {
      if (Platform.OS !== 'android') return;
      const resolvedGoal = Number(goal) > 0 ? Number(goal) : lastGoalRef.current;
      lastGoalRef.current = resolvedGoal;
      try {
        let status = await healthConnect.checkAvailability();
        if (status.status === 'permission-required' && (promptIfNeeded || !promptedOnceRef.current)) {
          promptedOnceRef.current = true;
          status = await healthConnect.connect();
        }
        if (status.status !== 'connected') {
          if (promptIfNeeded && status.message) {
            setHcStatus(status.message);
          }
          return;
        }
        setHcStatus('');
        const result = await healthConnect.syncDailyTotals({
          startDate: getDateDaysAgo(13),
          endDate: formatLocalDate(new Date()),
          goal: resolvedGoal,
        });
        if (result && Array.isArray(result.records) && result.records.length > 0) {
          pushStepsToWebApp(result.records);
        }
      } catch (err) {
        if (promptIfNeeded) {
          setHcStatus(err?.message || 'Could not read Health Connect steps.');
        }
      }
    },
    [pushStepsToWebApp]
  );

  // Automatically re-sync Health Connect whenever RankFit returns to foreground
  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    const sub = AppState.addEventListener('change', nextState => {
      if (nextState === 'active') {
        void syncHealthConnect(lastGoalRef.current, false);
      }
    });
    return () => sub.remove();
  }, [syncHealthConnect]);

  // Android hardware back button navigates inside WebView
  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (canGoBack && webViewRef.current) {
        webViewRef.current.goBack();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [canGoBack]);

  const ensureMicPermission = useCallback(async () => {
    if (Platform.OS !== 'android') return true;
    try {
      const has = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
      if (has) return true;
      const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
      return granted === PermissionsAndroid.RESULTS.GRANTED;
    } catch {
      return false;
    }
  }, []);

  const ensureCameraPermission = useCallback(async () => {
    if (Platform.OS !== 'android') return true;
    try {
      const has = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.CAMERA);
      if (has) return true;
      const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA);
      return granted === PermissionsAndroid.RESULTS.GRANTED;
    } catch {
      return false;
    }
  }, []);

  const handleWebViewMessage = event => {
    try {
      const msg = JSON.parse(event.nativeEvent.data);
      if (msg && msg.type === 'REQUEST_HEALTH_CONNECT_SYNC') {
        void syncHealthConnect(Number(msg.goal) || lastGoalRef.current, !msg.silent);
      } else if (msg && msg.type === 'REQUEST_MIC_PERMISSION') {
        void ensureMicPermission();
      } else if (msg && msg.type === 'REQUEST_CAMERA_PERMISSION') {
        void ensureCameraPermission();
      }
    } catch {
      // ignore non-JSON messages
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" backgroundColor="#FFFFFF" translucent={false} />

      {hcStatus ? (
        <View style={styles.banner}>
          <Text style={styles.bannerText} numberOfLines={2}>
            {hcStatus}
          </Text>
          <TouchableOpacity onPress={() => setHcStatus('')}>
            <Text style={styles.bannerClose}>Dismiss</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {errorMsg ? (
        <View style={styles.center}>
          <Text style={styles.errorTitle}>Could not load RankFit</Text>
          <Text style={styles.errorSub}>{errorMsg}</Text>
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={() => {
              setErrorMsg('');
              setLoading(true);
              webViewRef.current?.reload();
            }}>
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <WebView
          ref={webViewRef}
          source={{uri: RANKFIT_URL}}
          style={styles.webview}
          javaScriptEnabled
          domStorageEnabled
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          mediaCapturePermissionGrantType="grant"
          allowsBackForwardNavigationGestures
          onMessage={handleWebViewMessage}
          onLoadEnd={() => {
            setLoading(false);
            // Automatically sync recent Health Connect steps whenever RankFit loads
            void syncHealthConnect(lastGoalRef.current, false);
          }}
          onError={syntheticEvent => {
            setLoading(false);
            setErrorMsg(syntheticEvent.nativeEvent?.description || 'Check your internet connection.');
          }}
          onNavigationStateChange={navState => setCanGoBack(navState.canGoBack)}
        />
      )}

      {loading && !errorMsg ? (
        <View style={styles.loaderOverlay}>
          <ActivityIndicator size="large" color="#141916" />
          <Text style={styles.loaderText}>Opening RankFit…</Text>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    paddingTop: Platform.OS === 'android' ? RNStatusBar.currentHeight || 0 : 0,
  },
  webview: {flex: 1, backgroundColor: '#F5F4EE'},
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#141916',
  },
  bannerText: {flex: 1, color: '#FFFFFF', fontSize: 12, fontWeight: '600'},
  bannerClose: {color: '#C8F135', fontSize: 12, fontWeight: '700'},
  loaderOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#F5F4EE',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loaderText: {color: '#141916', fontSize: 14, fontWeight: '700'},
  center: {flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10},
  errorTitle: {fontSize: 20, fontWeight: '800', color: '#141916'},
  errorSub: {fontSize: 13, color: '#4A544E', textAlign: 'center'},
  retryBtn: {
    marginTop: 8,
    backgroundColor: '#C8F135',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
  },
  retryText: {color: '#141916', fontWeight: '800', fontSize: 14},
});
