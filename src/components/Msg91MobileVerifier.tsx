import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { FormField } from '@/components/FormField';
import { SpringButton } from '@/components/SpringButton';
import { StatusPill } from '@/components/StatusPill';
import { ApiError, ckcApi } from '@/services/apiClient';
import { useTheme } from '@/theme/ThemeProvider';

export function normalizeIndianPhone10(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]/.test(digits)) return digits;
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]/.test(digits.slice(2))) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0') && /^[6-9]/.test(digits.slice(1))) {
    return digits.slice(1);
  }
  return '';
}

interface Msg91MobileVerifierProps {
  mode: 'register' | 'profile';
  phone: string;
  email?: string;
  verified: boolean;
  disabled?: boolean;
  onPhoneChange: (nextPhone: string) => void;
  onVerified: (result: {
    phoneE164: string;
    mobileVerificationToken?: string;
    verifiedAt?: string;
  }) => void;
  onError?: (message: string) => void;
}

function buildMsg91WidgetHtml(params: {
  widgetId: string;
  tokenAuth: string;
  tenDigitPhone: string;
  resendIntervalSeconds: number;
  maxResends: number;
}): string {
  const cfgJson = JSON.stringify({
    widgetId: params.widgetId,
    tokenAuth: params.tokenAuth,
    tenDigitPhone: params.tenDigitPhone,
    resendIntervalSeconds: params.resendIntervalSeconds || 60,
    maxResends: params.maxResends || 2,
  });

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
  <title>CKC Mobile Verification</title>
  <style>
    * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    body { margin: 0; padding: 18px; background: #09090b; color: #f4f4f5; }
    .card { background: #141418; border: 1px solid #27272a; border-radius: 14px; padding: 16px; }
    .title { font-size: 16px; font-weight: 700; color: #fafafa; margin: 0 0 6px; }
    .sub { font-size: 13px; color: #a1a1aa; margin: 0 0 14px; }
    .phone { color: #c8a45d; font-weight: 700; }
    #ckc-msg91-captcha { margin: 12px 0; min-height: 44px; }
    .row { display: flex; gap: 8px; margin-top: 12px; }
    input {
      width: 100%; padding: 12px; border-radius: 10px; border: 1px solid #3f3f46;
      background: #09090b; color: #ffffff; font-size: 18px; letter-spacing: 6px; text-align: center;
    }
    button {
      width: 100%; padding: 12px 14px; border-radius: 10px; border: none; font-size: 14px;
      font-weight: 700; cursor: pointer; background: #c8a45d; color: #09090b;
    }
    button.secondary { background: #27272a; color: #e4e4e7; }
    button:disabled { opacity: 0.45; cursor: not-allowed; }
    .err { margin-top: 10px; color: #f87171; font-size: 13px; min-height: 18px; }
    .ok { margin-top: 10px; color: #4ade80; font-size: 13px; }
  </style>
</head>
<body>
  <div class="card">
    <p class="title">Verify Mobile Number</p>
    <p class="sub">Complete security check &amp; OTP for <span class="phone">+91 ${params.tenDigitPhone}</span></p>
    <div id="ckc-msg91-captcha"></div>
    <button id="sendBtn" type="button" disabled>Loading MSG91...</button>
    <div id="otpBox" style="display:none; margin-top: 14px;">
      <input id="otpInput" type="tel" inputmode="numeric" maxlength="6" placeholder="6-digit OTP" />
      <div class="row">
        <button id="verifyBtn" type="button">Verify OTP</button>
        <button id="resendBtn" type="button" class="secondary" disabled>Resend</button>
      </div>
    </div>
    <div id="status" class="err"></div>
  </div>
  <script src="https://verify.msg91.com/otp-provider.js"></script>
  <script>
    (function() {
      var CFG = ${cfgJson};
      var sendBtn = document.getElementById('sendBtn');
      var otpBox = document.getElementById('otpBox');
      var otpInput = document.getElementById('otpInput');
      var verifyBtn = document.getElementById('verifyBtn');
      var resendBtn = document.getElementById('resendBtn');
      var statusEl = document.getElementById('status');
      var reqId = undefined;
      var resends = 0;
      var cooldown = 0;
      var timer = null;

      function post(obj) {
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(JSON.stringify(obj));
        }
      }
      function setError(msg) {
        statusEl.className = 'err';
        statusEl.textContent = msg || '';
      }
      function setInfo(msg) {
        statusEl.className = 'ok';
        statusEl.textContent = msg || '';
      }
      function extractMsg(d, fb) {
        if (typeof d === 'string' && d.trim()) return d.trim();
        if (d && typeof d === 'object') {
          if (typeof d.message === 'string' && d.message.trim()) return d.message.trim();
          if (d.data && typeof d.data.message === 'string' && d.data.message.trim()) return d.data.message.trim();
        }
        return fb;
      }
      function extractToken(d) {
        if (typeof d === 'string' && d.trim()) return d.trim();
        if (d && typeof d === 'object') {
          if (typeof d.message === 'string' && d.message.trim()) return d.message.trim();
          if (d.data && typeof d.data === 'object' && typeof d.data.message === 'string') return d.data.message.trim();
          if (typeof d.accessToken === 'string' && d.accessToken.trim()) return d.accessToken.trim();
        }
        return '';
      }
      function startCooldown(sec) {
        cooldown = sec;
        if (timer) clearInterval(timer);
        resendBtn.disabled = true;
        resendBtn.textContent = 'Resend (' + cooldown + 's)';
        timer = setInterval(function() {
          cooldown--;
          if (cooldown <= 0) {
            clearInterval(timer);
            resendBtn.disabled = resends >= CFG.maxResends;
            resendBtn.textContent = resends >= CFG.maxResends ? 'Max Resends' : 'Resend OTP';
          } else {
            resendBtn.textContent = 'Resend (' + cooldown + 's)';
          }
        }, 1000);
      }

      if (typeof window.initSendOTP !== 'function') {
        setError('Unable to load MSG91 OTP SDK. Check internet connection.');
        return;
      }

      window.initSendOTP({
        widgetId: CFG.widgetId,
        tokenAuth: CFG.tokenAuth,
        exposeMethods: true,
        captchaRenderId: 'ckc-msg91-captcha',
        success: function() {},
        failure: function(err) {
          setError(extractMsg(err, 'MSG91 widget initialization failed.'));
        }
      });

      var readyCheck = setInterval(function() {
        if (typeof window.sendOtp === 'function' && typeof window.verifyOtp === 'function') {
          clearInterval(readyCheck);
          sendBtn.disabled = false;
          sendBtn.textContent = 'Send OTP via SMS';
        }
      }, 150);

      sendBtn.addEventListener('click', function() {
        setError('');
        sendBtn.disabled = true;
        sendBtn.textContent = 'Sending...';
        window.sendOtp(
          '91' + CFG.tenDigitPhone,
          function(data) {
            reqId = (data && data.reqId) || (data && data.message) || undefined;
            sendBtn.style.display = 'none';
            otpBox.style.display = 'block';
            setInfo('OTP sent to +91 ' + CFG.tenDigitPhone);
            startCooldown(CFG.resendIntervalSeconds);
          },
          function(err) {
            sendBtn.disabled = false;
            sendBtn.textContent = 'Send OTP via SMS';
            setError(extractMsg(err, 'Failed to send SMS OTP. Complete the captcha and retry.'));
          }
        );
      });

      resendBtn.addEventListener('click', function() {
        if (cooldown > 0 || resends >= CFG.maxResends) return;
        setError('');
        resendBtn.disabled = true;
        window.retryOtp(
          null,
          function() {
            resends++;
            setInfo('OTP resent.');
            startCooldown(CFG.resendIntervalSeconds);
          },
          function(err) {
            resendBtn.disabled = false;
            setError(extractMsg(err, 'Failed to resend OTP.'));
          },
          reqId
        );
      });

      verifyBtn.addEventListener('click', function() {
        var code = (otpInput.value || '').replace(/\\D/g, '');
        if (code.length < 4) {
          setError('Enter the 6-digit OTP.');
          return;
        }
        setError('');
        verifyBtn.disabled = true;
        verifyBtn.textContent = 'Verifying...';
        window.verifyOtp(
          code,
          function(data) {
            var tok = extractToken(data);
            if (!tok) {
              verifyBtn.disabled = false;
              verifyBtn.textContent = 'Verify OTP';
              setError('MSG91 did not return a verification token.');
              return;
            }
            post({ type: 'verified', accessToken: tok });
          },
          function(err) {
            verifyBtn.disabled = false;
            verifyBtn.textContent = 'Verify OTP';
            setError(extractMsg(err, 'Incorrect or expired OTP.'));
          },
          reqId
        );
      });
    })();
  </script>
</body>
</html>`;
}

export function Msg91MobileVerifier({
  mode,
  phone,
  email,
  verified,
  disabled = false,
  onPhoneChange,
  onVerified,
  onError,
}: Msg91MobileVerifierProps) {
  const { palette } = useTheme();
  const [modalOpen, setModalOpen] = useState(false);
  const [loadingConfig, setLoadingConfig] = useState(false);
  const [verifyingServer, setVerifyingServer] = useState(false);
  const [widgetCfg, setWidgetCfg] = useState<{
    widgetId: string;
    tokenAuth: string;
    resendIntervalSeconds: number;
    maxResends: number;
  } | null>(null);

  const tenDigit = useMemo(() => normalizeIndianPhone10(phone), [phone]);

  const handleOpenWidget = async () => {
    if (!tenDigit) {
      onError?.('Enter a valid 10-digit Indian mobile number (+91).');
      return;
    }
    setLoadingConfig(true);
    try {
      const cfg = await ckcApi.getMobileOtpConfig();
      if (!cfg.widgetId || !cfg.tokenAuth) {
        onError?.('MSG91 mobile verification is not configured on the server.');
        return;
      }
      setWidgetCfg({
        widgetId: cfg.widgetId,
        tokenAuth: cfg.tokenAuth,
        resendIntervalSeconds: cfg.resendIntervalSeconds || 60,
        maxResends: cfg.maxResends || 2,
      });
      setModalOpen(true);
    } catch (err) {
      onError?.(err instanceof ApiError ? err.message : 'Unable to load MSG91 configuration.');
    } finally {
      setLoadingConfig(false);
    }
  };

  const handleWebViewMessage = async (event: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data) as { type?: string; accessToken?: string };
      if (msg.type !== 'verified' || !msg.accessToken) return;
      setModalOpen(false);
      setVerifyingServer(true);
      if (mode === 'register') {
        const res = await ckcApi.verifyMobileRegisterMsg91(tenDigit, msg.accessToken, email);
        onVerified({
          phoneE164: res.phoneE164,
          mobileVerificationToken: res.mobileVerificationToken,
          verifiedAt: res.verifiedAt,
        });
      } else {
        const res = await ckcApi.verifyPlayerMobileMsg91(tenDigit, msg.accessToken);
        onVerified({
          phoneE164: res.phoneE164,
          verifiedAt: res.verifiedAt,
        });
      }
    } catch (err) {
      onError?.(err instanceof ApiError ? err.message : 'Server-side mobile verification failed.');
    } finally {
      setVerifyingServer(false);
    }
  };

  return (
    <View>
      <FormField
        label="Mobile Number (India +91) *"
        keyboardType="phone-pad"
        value={phone}
        editable={!verified && !disabled}
        onChangeText={onPhoneChange}
        placeholder="10-digit Indian mobile number"
      />
      <View style={styles.row}>
        <StatusPill
          label={verified ? 'Mobile Verified' : 'Mobile Pending'}
          tone={verified ? 'success' : 'warning'}
        />
        {!verified ? (
          <SpringButton
            title={verifyingServer ? 'Verifying...' : loadingConfig ? 'Loading...' : 'Verify via MSG91'}
            variant="outline"
            disabled={disabled || loadingConfig || verifyingServer}
            onPress={handleOpenWidget}
          />
        ) : null}
      </View>

      <Modal visible={modalOpen} transparent animationType="slide" onRequestClose={() => setModalOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: palette.text }]}>MSG91 Mobile Verification</Text>
              <Pressable onPress={() => setModalOpen(false)} hitSlop={10}>
                <Ionicons name="close" size={22} color={palette.textMuted} />
              </Pressable>
            </View>
            {widgetCfg ? (
              <WebView
                style={styles.webview}
                originWhitelist={['*']}
                javaScriptEnabled
                domStorageEnabled
                source={{
                  html: buildMsg91WidgetHtml({
                    ...widgetCfg,
                    tenDigitPhone: tenDigit,
                  }),
                  baseUrl: 'https://www.chessknightclub.in',
                }}
                onMessage={handleWebViewMessage}
                startInLoadingState
                renderLoading={() => (
                  <View style={styles.loader}>
                    <ActivityIndicator color={palette.gold} />
                  </View>
                )}
              />
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    height: 440,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  modalTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  webview: {
    flex: 1,
    backgroundColor: '#09090b',
  },
  loader: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#09090b',
  },
});
