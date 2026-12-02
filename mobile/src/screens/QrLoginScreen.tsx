import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import jsQR from 'jsqr';
import {
  Camera,
  Flashlight,
  FlashlightOff,
  QrCode,
  ShieldCheck,
  Fingerprint,
  Mail,
  CheckCircle2,
  AlertTriangle,
  WifiOff,
  Clock,
  RefreshCw,
  ImagePlus,
  KeyRound,
  UserX,
  ArrowRight,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import {
  createQrLoginChallenge,
  verifyQrDeviceChallenge,
  verifyQrOtpChallenge,
  resendQrLoginOtp,
  type QrChallengeResponse,
} from '../api/endpoints';
import {
  getOrCreateDeviceId,
  signChallengeWithBiometricDevice,
  enrollCurrentDeviceForQrLogin,
  BiometricAuthCancelledError,
} from '../utils/biometricDeviceAuth';
import { tapHaptic } from '../utils/serverConfig';
import { toFriendlyErrorMessage } from '../utils/friendlyError';
import { decodeQrFromImageElement } from '../utils/qrImageDecoder';
import { SubScreenHeader, MobileButton } from '../components/MobilePrimitives';
import { EASE_SMOOTH } from '../components/MotionPrimitives';
import { POST_LOGIN_TARGET_KEY } from './LoginScreen';

type QrScreenState =
  | 'requesting_permission'
  | 'scanning'
  | 'qr_detected'
  | 'verifying_id'
  | 'confirm_identity'
  | 'success'
  | 'invalid_qr'
  | 'expired_challenge'
  | 'account_not_found'
  | 'verification_failed'
  | 'camera_unavailable'
  | 'network_unavailable';

export const QrLoginScreen: React.FC = () => {
  const navigate = useNavigate();
  const { completeSession, isAuthenticated, isLoading } = useAuth();
  const completedInThisFlowRef = useRef(false);

  useEffect(() => {
    if (!isLoading && isAuthenticated && !completedInThisFlowRef.current) {
      navigate('/home', { replace: true });
    }
  }, [isAuthenticated, isLoading, navigate]);

  const [uiState, setUiState] = useState<QrScreenState>('requesting_permission');
  const [statusMessage, setStatusMessage] = useState('');
  const [cameraErrorReason, setCameraErrorReason] = useState('');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  const [challenge, setChallenge] = useState<QrChallengeResponse | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [offerEnroll, setOfferEnroll] = useState(false);
  const [enrolling, setEnrolling] = useState(false);
  const [signedInUserEmail, setSignedInUserEmail] = useState<string | undefined>(undefined);
  const [signedInStudentId, setSignedInStudentId] = useState<string | undefined>(undefined);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const scanLockRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  const resolveDestination = (): string => {
    try {
      const target = sessionStorage.getItem(POST_LOGIN_TARGET_KEY);
      if (target) {
        sessionStorage.removeItem(POST_LOGIN_TARGET_KEY);
        return target;
      }
    } catch {}
    return '/home';
  };

  // Handle a decoded QR text payload through the secure server challenge protocol
  const handleDecodedQr = useCallback(
    async (rawText: string) => {
      if (scanLockRef.current) return;
      scanLockRef.current = true;
      tapHaptic();
      stopCamera();

      setUiState('qr_detected');
      setStatusMessage('Scholar ID QR detected...');

      // Short visual confirmation beat before server validation
      await new Promise((r) => setTimeout(r, 380));

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setUiState('network_unavailable');
        setStatusMessage('No internet connection detected. Reconnect and try again.');
        return;
      }

      setUiState('verifying_id');
      setStatusMessage('Validating your Scholar ID with QCYDO...');

      try {
        const deviceId = getOrCreateDeviceId();
        const res = await createQrLoginChallenge(rawText, deviceId);
        const ch = res.data;
        setChallenge(ch);
        setSecondsLeft(Math.max(10, ch.expiresInSeconds || 120));
        setOtpDigits(['', '', '', '', '', '']);
        setStatusMessage(ch.message);
        setUiState('confirm_identity');

        // Auto-prompt biometrics immediately if this device is already enrolled
        if (ch.verificationMethod === 'biometric_device') {
          setTimeout(() => {
            void runBiometricVerification(ch);
          }, 260);
        } else {
          setTimeout(() => otpRefs.current[0]?.focus(), 180);
        }
      } catch (err: any) {
        if (!err?.response) {
          setUiState('network_unavailable');
          setStatusMessage(
            'Unable to connect. Please check your internet connection and try again.'
          );
          return;
        }
        const code = err.response?.data?.code;
        const msg = toFriendlyErrorMessage(err, 'Unable to validate this QR code.');
        setStatusMessage(msg);

        if (code === 'INVALID_QR') {
          setUiState('invalid_qr');
        } else if (code === 'ACCOUNT_NOT_FOUND') {
          setUiState('account_not_found');
        } else if (code === 'CHALLENGE_EXPIRED') {
          setUiState('expired_challenge');
        } else {
          setUiState('verification_failed');
        }
      }
    },
    [stopCamera]
  );

  // Start live smartphone rear camera + jsQR scan loop
  const startScanner = useCallback(async () => {
    stopCamera();
    scanLockRef.current = false;
    setChallenge(null);
    setStatusMessage('');
    setCameraErrorReason('');

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setUiState('network_unavailable');
      setStatusMessage('Internet connection is required to verify your Scholar ID.');
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setUiState('camera_unavailable');
      setCameraErrorReason(
        'Camera access is unavailable on this browser. You can upload a photo of your Scholar ID QR or sign in manually.'
      );
      return;
    }

    setUiState('requesting_permission');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      streamRef.current = stream;

      // Detect flashlight / torch capability
      const track = stream.getVideoTracks()[0];
      if (track && typeof track.getCapabilities === 'function') {
        const caps = track.getCapabilities() as MediaTrackCapabilities & { torch?: boolean };
        setTorchSupported(Boolean(caps?.torch));
      }

      setUiState('scanning');

      // Attach stream once <video> mounts
      requestAnimationFrame(() => {
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        video.setAttribute('playsinline', 'true');
        video.play().catch(() => {});

        const tick = () => {
          if (scanLockRef.current || !videoRef.current || !canvasRef.current) return;
          const v = videoRef.current;
          if (v.readyState === v.HAVE_ENOUGH_DATA && v.videoWidth > 0 && v.videoHeight > 0) {
            const c = canvasRef.current;
            c.width = v.videoWidth;
            c.height = v.videoHeight;
            const ctx = c.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(v, 0, 0, c.width, c.height);
              const imageData = ctx.getImageData(0, 0, c.width, c.height);
              const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
                inversionAttempts: 'dontInvert',
              });
              if (decoded?.data) {
                void handleDecodedQr(decoded.data);
                return;
              }
            }
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      });
    } catch (err: any) {
      setUiState('camera_unavailable');
      const name = String(err?.name || '');
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setCameraErrorReason(
          'Camera permission was denied. Enable camera access in Settings, upload a Scholar ID photo, or use manual login.'
        );
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setCameraErrorReason(
          'No camera was detected on this device. You can upload a photo of your Scholar ID QR or sign in manually.'
        );
      } else {
        setCameraErrorReason(
          'Could not open camera right now. You can upload a Scholar ID QR photo or sign in with email & password.'
        );
      }
    }
  }, [stopCamera, handleDecodedQr]);

  useEffect(() => {
    void startScanner();
    return () => stopCamera();
  }, [startScanner, stopCamera]);

  // Challenge TTL countdown
  useEffect(() => {
    if (uiState !== 'confirm_identity' || secondsLeft <= 0) return;
    const t = setTimeout(() => {
      if (secondsLeft <= 1) {
        setSecondsLeft(0);
        setUiState('expired_challenge');
        setStatusMessage('This authentication challenge expired. Please scan your Scholar ID again.');
      } else {
        setSecondsLeft((s) => s - 1);
      }
    }, 1000);
    return () => clearTimeout(t);
  }, [uiState, secondsLeft]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    try {
      const next = !torchOn;
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
      tapHaptic();
    } catch {
      toast.info('Flashlight control is not supported on this lens.');
      setTorchSupported(false);
    }
  };

  // Allow decoding a Scholar ID QR from a downloaded QR PNG or smartphone screenshot
  const handleImageFileScan = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    stopCamera();
    scanLockRef.current = false;
    setUiState('verifying_id');
    setStatusMessage('Scanning uploaded image for your Scholar ID QR...');

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        void (async () => {
          try {
            const decodedText = await decodeQrFromImageElement(img);
            if (decodedText) {
              await handleDecodedQr(decodedText);
              return;
            }
            setUiState('invalid_qr');
            setStatusMessage(
              'No readable QR code found in this photo. Tip: Open Digital Scholar ID, flip to the back, click the QR to open the Official QR Pass, and tap Download QR.'
            );
          } catch {
            setUiState('invalid_qr');
            setStatusMessage(
              'Could not read that image. Try downloading your Official QR PNG from the Digital Scholar ID screen.'
            );
          }
        })();
      };
      img.onerror = () => {
        setUiState('invalid_qr');
        setStatusMessage('Could not load that image file. Please select a valid PNG or JPG photo.');
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const runBiometricVerification = async (activeChallenge: QrChallengeResponse) => {
    setVerifying(true);
    setStatusMessage('Waiting for biometric confirmation...');
    try {
      const proof = await signChallengeWithBiometricDevice({
        challengeId: activeChallenge.challengeId,
        nonce: activeChallenge.nonce,
      });

      const res = await verifyQrDeviceChallenge({
        challengeId: activeChallenge.challengeId,
        deviceId: proof.deviceId,
        signature: proof.signature,
      });

      if (res.data?.token && res.data?.user) {
        completedInThisFlowRef.current = true;
        completeSession(res.data.token, res.data.user);
        setUiState('success');
        setStatusMessage(`Welcome back, ${res.data.user.name}!`);
        setTimeout(() => navigate(resolveDestination(), { replace: true }), 900);
      }
    } catch (err: any) {
      if (err instanceof BiometricAuthCancelledError) {
        setUiState('verification_failed');
        setStatusMessage(
          'Biometric confirmation did not succeed. Tap Try Again or use Email & Password.'
        );
        return;
      }
      if (!err?.response) {
        setUiState('network_unavailable');
        setStatusMessage('Connection interrupted during verification. Please try again.');
        return;
      }
      const code = err.response?.data?.code;
      const msg = toFriendlyErrorMessage(err, 'Verification could not be completed.');
      setStatusMessage(msg);
      if (code === 'CHALLENGE_EXPIRED') setUiState('expired_challenge');
      else setUiState('verification_failed');
    } finally {
      setVerifying(false);
    }
  };

  const handleOtpInput = (idx: number, raw: string) => {
    const clean = raw.replace(/\D/g, '');
    if (clean.length === 6) {
      setOtpDigits(clean.split(''));
      otpRefs.current[5]?.focus();
      return;
    }
    const next = [...otpDigits];
    next[idx] = clean.slice(-1);
    setOtpDigits(next);
    if (clean && idx < 5) otpRefs.current[idx + 1]?.focus();
  };

  const handleOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challenge) return;
    const code = otpDigits.join('');
    if (code.length !== 6) {
      toast.error('Enter the 6-digit verification code.');
      return;
    }
    setVerifying(true);
    try {
      const res = await verifyQrOtpChallenge({ challengeId: challenge.challengeId, otp: code });
      if (res.data?.token && res.data?.user) {
        completedInThisFlowRef.current = true;
        completeSession(res.data.token, res.data.user);
        setSignedInUserEmail(res.data.user.email);
        setSignedInStudentId(res.data.user.student_id || res.data.user.studentId);
        setOfferEnroll(Boolean(res.data.canEnrollDevice));
        setUiState('success');
        setStatusMessage(`Welcome back, ${res.data.user.name}!`);
        if (!res.data.canEnrollDevice) {
          setTimeout(() => navigate(resolveDestination(), { replace: true }), 900);
        }
      }
    } catch (err: any) {
      if (!err?.response) {
        setUiState('network_unavailable');
        setStatusMessage('Network interrupted while verifying code.');
        return;
      }
      const errCode = err.response?.data?.code;
      const msg = toFriendlyErrorMessage(err, 'Invalid or expired verification code.');
      if (errCode === 'CHALLENGE_EXPIRED') {
        setStatusMessage(msg);
        setUiState('expired_challenge');
      } else if (errCode === 'CHALLENGE_USED' || errCode === 'TOO_MANY_ATTEMPTS') {
        setStatusMessage(msg);
        setUiState('verification_failed');
      } else {
        toast.error(msg);
      }
    } finally {
      setVerifying(false);
    }
  };

  const handleEnrollAfterLogin = async () => {
    setEnrolling(true);
    try {
      await enrollCurrentDeviceForQrLogin(signedInUserEmail, signedInStudentId);
      toast.success('Biometric QR Quick Login enabled on this device!');
      navigate(resolveDestination(), { replace: true });
    } catch (err: any) {
      toast.error(
        toFriendlyErrorMessage(
          err,
          'Could not enroll this device right now. You can enable it anytime in Settings.'
        )
      );
      navigate(resolveDestination(), { replace: true });
    } finally {
      setEnrolling(false);
    }
  };

  const formatTimer = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  return (
    <div className="mobile-shell-frame min-h-[100dvh] bg-[#061126] text-white flex flex-col">
      <SubScreenHeader
        title="Scan Scholar ID"
        subtitle="Secure QCYDO Quick Sign-In"
        variant="navy"
        showWave
        onBack={() => {
          stopCamera();
          navigate('/login');
        }}
        rightSlot={
          uiState === 'scanning' && torchSupported ? (
            <button
              type="button"
              onClick={toggleTorch}
              aria-label={torchOn ? 'Turn flashlight off' : 'Turn flashlight on'}
              className={`h-10 w-10 rounded-xl inline-flex items-center justify-center cursor-pointer transition-colors ${
                torchOn ? 'bg-amber-400 text-[#0B162C]' : 'bg-white/12 text-white'
              }`}
            >
              {torchOn ? <FlashlightOff className="h-5 w-5" /> : <Flashlight className="h-5 w-5" />}
            </button>
          ) : undefined
        }
      />

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleImageFileScan}
      />
      <canvas ref={canvasRef} className="hidden" />

      <div className="flex-1 flex flex-col justify-between p-4 safe-pb-6 gap-4">
          {/* 1. REQUESTING CAMERA PERMISSION */}
          {uiState === 'requesting_permission' && (
            <motion.div
              key="perm"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="my-auto text-center space-y-4 px-4"
            >
              <div className="h-16 w-16 rounded-3xl bg-blue-500/20 border border-blue-400/30 text-sky-300 flex items-center justify-center mx-auto">
                <Camera className="h-8 w-8 animate-pulse" />
              </div>
              <div className="space-y-1.5">
                <h2 className="font-heading font-extrabold text-lg">Requesting Camera Access</h2>
                <p className="text-xs text-blue-100/80 leading-relaxed max-w-[280px] mx-auto">
                  Allow EduScholar to use your camera to scan your official Digital or Physical
                  Scholar ID QR code.
                </p>
              </div>
              <div className="pt-2 flex flex-col gap-2 max-w-[260px] mx-auto">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-10 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ImagePlus className="h-4 w-4 text-amber-300" />
                  Upload Scholar ID QR Photo
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopCamera();
                    navigate('/login');
                  }}
                  className="h-9 text-xs font-semibold text-blue-200/85 hover:text-white cursor-pointer"
                >
                  Sign in with Email &amp; Password instead
                </button>
              </div>
            </motion.div>
          )}

          {/* 2. ACTIVE LIVE CAMERA QR SCANNER */}
          {uiState === 'scanning' && (
            <motion.div
              key="scanning"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="flex-1 flex flex-col justify-between gap-4"
            >
              <div className="relative flex-1 min-h-[360px] rounded-[28px] overflow-hidden bg-slate-950 border border-white/15 shadow-2xl">
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  className="absolute inset-0 w-full h-full object-cover"
                />
                {/* Dimmed vignette around scanning frame */}
                <div className="absolute inset-0 bg-slate-950/35 flex flex-col items-center justify-center p-6">
                  <div className="relative w-[228px] h-[228px] rounded-3xl border border-white/25 bg-transparent shadow-[0_0_0_9999px_rgba(4,10,24,0.52)]">
                    {/* Glowing GovServe Gold & Royal Corner Brackets */}
                    <span className="absolute -top-0.5 -left-0.5 h-8 w-8 border-t-[4px] border-l-[4px] border-amber-400 rounded-tl-2xl" />
                    <span className="absolute -top-0.5 -right-0.5 h-8 w-8 border-t-[4px] border-r-[4px] border-amber-400 rounded-tr-2xl" />
                    <span className="absolute -bottom-0.5 -left-0.5 h-8 w-8 border-b-[4px] border-l-[4px] border-amber-400 rounded-bl-2xl" />
                    <span className="absolute -bottom-0.5 -right-0.5 h-8 w-8 border-b-[4px] border-r-[4px] border-amber-400 rounded-br-2xl" />

                    {/* Animated laser line */}
                    <motion.div
                      animate={{ y: [18, 200, 18] }}
                      transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                      className="absolute inset-x-3 h-[2.5px] rounded-full bg-gradient-to-r from-transparent via-sky-400 to-transparent shadow-[0_0_12px_rgba(56,189,248,0.9)]"
                    />
                  </div>
                </div>

                {/* Instruction Banner */}
                <div className="absolute bottom-4 inset-x-4 text-center">
                  <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#07142C]/85 backdrop-blur-md border border-white/15 text-xs font-bold text-white shadow-lg">
                    <QrCode className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                    <span>Position your Scholar ID QR code inside the frame.</span>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="p-3 rounded-2xl bg-white/[0.06] border border-white/10 text-[11px] text-blue-100/80 flex items-center gap-2.5">
                  <ShieldCheck className="h-4.5 w-4.5 text-emerald-400 shrink-0" />
                  <span>
                    Scanning identifies your Scholar ID only. Biometrics or email OTP is required
                    to confirm ownership.
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[46px] px-3 rounded-2xl bg-white/10 border border-white/15 text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer"
                  >
                    <ImagePlus className="h-4 w-4 text-sky-300" />
                    <span>Scan from Photo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      stopCamera();
                      navigate('/login');
                    }}
                    className="min-h-[46px] px-3 rounded-2xl bg-white/10 border border-white/15 text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer"
                  >
                    <KeyRound className="h-4 w-4 text-amber-300" />
                    <span>Manual Login</span>
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {/* 3 & 4. QR DETECTED / VERIFYING SCHOLAR ID */}
          {(uiState === 'qr_detected' || uiState === 'verifying_id') && (
            <motion.div
              key="verifying"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="my-auto text-center space-y-4 px-4"
            >
              <div className="h-18 w-18 rounded-3xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center mx-auto">
                <QrCode className="h-9 w-9 animate-pulse" />
              </div>
              <div className="space-y-1.5">
                <h2 className="font-heading font-extrabold text-lg">
                  {uiState === 'qr_detected' ? 'QR Code Detected' : 'Verifying Scholar ID'}
                </h2>
                <p className="text-xs text-blue-100/80">{statusMessage}</p>
              </div>
            </motion.div>
          )}

          {/* 5. CONFIRMING IDENTITY (Biometric Device OR Email OTP Fallback) */}
          {uiState === 'confirm_identity' && challenge && (
            <motion.div
              key="confirm"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.24, ease: EASE_SMOOTH }}
              className="my-auto rounded-[28px] glass-hero-card text-foreground p-6 space-y-5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-500/12 border border-blue-400/35 text-[#1D4ED8] dark:text-sky-300 text-[11px] font-extrabold">
                  <ShieldCheck className="h-3.5 w-3.5" /> Identity Check
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-mono font-bold text-amber-700 dark:text-amber-300 bg-amber-500/12 px-2.5 py-1 rounded-full border border-amber-400/35">
                  <Clock className="h-3.5 w-3.5" /> {formatTimer(secondsLeft)}
                </span>
              </div>

              {/* Masked Account Recognition (No sensitive info leaked!) */}
              <div className="p-3.5 rounded-2xl bg-blue-500/8 dark:bg-[#081327]/70 border border-blue-200/60 dark:border-blue-400/25 flex items-center gap-3">
                <div className="h-11 w-11 rounded-2xl bg-[#0B1B38] text-amber-300 flex items-center justify-center shrink-0">
                  {challenge.verificationMethod === 'biometric_device' ? (
                    <Fingerprint className="h-6 w-6" />
                  ) : (
                    <Mail className="h-5 w-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-foreground truncate">
                    Scholar Account: {challenge.maskedName}
                  </p>
                  <p className="text-[11px] text-muted truncate mt-0.5">
                    {challenge.verificationMethod === 'biometric_device'
                      ? `Trusted Device • ${challenge.trustedDeviceName || 'Enrolled Phone'}`
                      : `Code sent to ${challenge.maskedEmail}`}
                  </p>
                </div>
              </div>

              {challenge.verificationMethod === 'biometric_device' ? (
                <div className="space-y-3 text-center">
                  <h2 className="font-heading font-extrabold text-lg text-[#0B162C]">
                    Confirm Your Identity
                  </h2>
                  <p className="text-xs text-[#52627A] leading-relaxed">
                    Use your fingerprint, face authentication, or device PIN to unlock your secure
                    signing key and finish signing in.
                  </p>
                  <MobileButton
                    size="lg"
                    loading={verifying}
                    className="w-full"
                    onClick={() => void runBiometricVerification(challenge)}
                  >
                    <Fingerprint className="h-5 w-5" /> Verify with Biometrics
                  </MobileButton>
                  <button
                    type="button"
                    onClick={() => navigate('/login')}
                    className="text-xs font-bold text-[#52627A] py-1 cursor-pointer"
                  >
                    Use Email &amp; Password instead
                  </button>
                </div>
              ) : (
                <form onSubmit={handleOtpSubmit} className="space-y-4">
                  <div className="space-y-1">
                    <h2 className="font-heading font-extrabold text-lg text-[#0B162C]">
                      Verify This Device
                    </h2>
                    <p className="text-xs text-[#52627A] leading-relaxed">
                      This phone isn&apos;t enrolled yet. Enter the 6-digit code sent to{' '}
                      <span className="font-bold text-[#0B162C]">{challenge.maskedEmail}</span>.
                    </p>
                  </div>

                  <div className="grid grid-cols-6 gap-1.5">
                    {otpDigits.map((digit, idx) => (
                      <input
                        key={idx}
                        ref={(el) => {
                          otpRefs.current[idx] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={digit}
                        onChange={(e) => handleOtpInput(idx, e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Backspace' && !digit && idx > 0) {
                            otpRefs.current[idx - 1]?.focus();
                          }
                        }}
                        className="h-12 rounded-2xl border border-[#D8E2F0] bg-[#F4F7FC] text-center font-heading font-extrabold text-lg text-[#0B162C] focus:bg-white focus:outline-none focus:border-[#1D4ED8] focus:ring-4 focus:ring-blue-500/15"
                      />
                    ))}
                  </div>

                  <MobileButton type="submit" size="lg" loading={verifying} className="w-full">
                    Confirm &amp; Sign In <ArrowRight className="h-4 w-4" />
                  </MobileButton>

                  <div className="flex items-center justify-between text-xs">
                    <button
                      type="button"
                      onClick={() => void startScanner()}
                      className="text-[#52627A] font-semibold cursor-pointer"
                    >
                      Scan again
                    </button>
                    <button
                      type="button"
                      disabled={resending}
                      onClick={async () => {
                        setResending(true);
                        try {
                          const r = await resendQrLoginOtp(challenge.challengeId);
                          toast.success(r.data?.message || 'Verification code resent.');
                        } catch {
                          toast.error('Could not resend code. Please scan again.');
                        } finally {
                          setResending(false);
                        }
                      }}
                      className="text-[#1D4ED8] font-bold disabled:opacity-50 cursor-pointer"
                    >
                      {resending ? 'Sending...' : 'Resend code'}
                    </button>
                  </div>
                </form>
              )}
            </motion.div>
          )}

          {/* 6. SUCCESSFUL LOGIN (+ Optional Biometric Device Enrollment) */}
          {uiState === 'success' && (
            <motion.div
              key="success"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="my-auto rounded-[28px] bg-[#F8FAFE] text-[#0B162C] p-6 text-center space-y-4 shadow-2xl"
            >
              <div className="h-16 w-16 rounded-3xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="h-9 w-9" />
              </div>
              <div className="space-y-1">
                <h2 className="font-heading font-extrabold text-lg">Identity Confirmed!</h2>
                <p className="text-xs text-[#52627A]">{statusMessage}</p>
              </div>

              {offerEnroll && (
                <div className="pt-2 space-y-2.5 border-t border-[#DCE5F2]">
                  <p className="text-xs text-[#52627A] leading-relaxed">
                    Enroll this phone now so future Scholar ID QR scans only need your{' '}
                    <span className="font-bold text-[#0B162C]">Fingerprint / Face / PIN</span>?
                  </p>
                  <MobileButton
                    size="lg"
                    loading={enrolling}
                    className="w-full"
                    onClick={handleEnrollAfterLogin}
                  >
                    <Fingerprint className="h-5 w-5" /> Enable Fast Biometric QR Login
                  </MobileButton>
                  <button
                    type="button"
                    onClick={() => navigate(resolveDestination(), { replace: true })}
                    className="text-xs font-bold text-[#52627A] py-1 cursor-pointer"
                  >
                    Maybe Later — Continue to Portal
                  </button>
                </div>
              )}
            </motion.div>
          )}

          {/* 7-12. CLEAR RECOVERY STATES (Invalid QR / Expired / Not Found / Failed / Camera / Network) */}
          {(uiState === 'invalid_qr' ||
            uiState === 'expired_challenge' ||
            uiState === 'account_not_found' ||
            uiState === 'verification_failed' ||
            uiState === 'camera_unavailable' ||
            uiState === 'network_unavailable') && (
            <motion.div
              key={uiState}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="my-auto rounded-[28px] bg-[#F8FAFE] text-[#0B162C] p-6 text-center space-y-4 shadow-2xl"
            >
              <div
                className={`h-16 w-16 rounded-3xl flex items-center justify-center mx-auto ${
                  uiState === 'network_unavailable'
                    ? 'bg-amber-100 text-amber-700'
                    : uiState === 'camera_unavailable'
                    ? 'bg-blue-100 text-[#1D4ED8]'
                    : 'bg-rose-100 text-rose-600'
                }`}
              >
                {uiState === 'network_unavailable' ? (
                  <WifiOff className="h-8 w-8" />
                ) : uiState === 'camera_unavailable' ? (
                  <Camera className="h-8 w-8" />
                ) : uiState === 'account_not_found' ? (
                  <UserX className="h-8 w-8" />
                ) : uiState === 'expired_challenge' ? (
                  <Clock className="h-8 w-8" />
                ) : (
                  <AlertTriangle className="h-8 w-8" />
                )}
              </div>

              <div className="space-y-1.5">
                <h2 className="font-heading font-extrabold text-lg">
                  {uiState === 'invalid_qr' && 'Invalid Scholar ID QR'}
                  {uiState === 'expired_challenge' && 'Verification Challenge Expired'}
                  {uiState === 'account_not_found' && 'Student Account Not Found'}
                  {uiState === 'verification_failed' && 'Verification Could Not Be Completed'}
                  {uiState === 'camera_unavailable' && 'Camera Unavailable'}
                  {uiState === 'network_unavailable' && 'Network Unavailable'}
                </h2>
                <p className="text-xs text-[#52627A] leading-relaxed">
                  {uiState === 'camera_unavailable' ? cameraErrorReason : statusMessage}
                </p>
              </div>

              <div className="space-y-2.5 pt-1">
                {uiState === 'camera_unavailable' ? (
                  <MobileButton
                    size="lg"
                    className="w-full"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <ImagePlus className="h-4.5 w-4.5" /> Scan Scholar ID from Photo
                  </MobileButton>
                ) : (
                  <MobileButton size="lg" className="w-full" onClick={() => void startScanner()}>
                    <RefreshCw className="h-4 w-4" /> Scan Scholar ID Again
                  </MobileButton>
                )}

                <MobileButton
                  variant="outline"
                  size="md"
                  className="w-full !bg-[#EEF3FA] !text-[#0B162C] !border-[#D8E2F0]"
                  onClick={() => navigate('/login')}
                >
                  <KeyRound className="h-4 w-4" /> Sign In with Email &amp; Password
                </MobileButton>

                {uiState === 'account_not_found' && (
                  <button
                    type="button"
                    onClick={() => navigate('/register')}
                    className="text-xs font-extrabold text-[#1D4ED8] py-1 cursor-pointer"
                  >
                    Create Student Account →
                  </button>
                )}
              </div>
            </motion.div>
          )}
      </div>
    </div>
  );
};
