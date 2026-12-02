import { useEffect, useRef, useState } from 'react';
import { analyzeFaceImage, generateProfileAndRoutine } from './api';

const QUESTIONS = [
  {
    key: 'tightness',
    title: '1. Right after you wash your face, how does your skin usually feel?',
    options: [
      { value: 'never', label: 'Soft & comfortable — no tightness at all' },
      { value: 'sometimes', label: 'A little tight, especially around the cheeks' },
      { value: 'always', label: 'Very tight or dry until I put on moisturizer' },
    ],
  },
  {
    key: 'oiliness',
    title: '2. As the day goes on, how does your skin behave?',
    options: [
      { value: 'rarely', label: 'Stays mostly matte and balanced' },
      { value: 'tzone', label: 'Gets shiny in my T-zone (forehead, nose, chin)' },
      { value: 'allover', label: 'Gets noticeably oily all over' },
    ],
  },
  {
    key: 'acneFreq',
    title: '3. A photo only captures today — how often do breakouts or pimples show up for you?',
    options: [
      { value: 'rarely', label: 'Rarely, maybe the odd spot now and then' },
      { value: 'occasionally', label: 'Occasionally, like around stress or certain weeks' },
      { value: 'frequently', label: 'Frequently — I deal with breakouts pretty regularly' },
    ],
  },
  {
    key: 'sensitivity',
    title: '4. When you try a new cleanser, serum, or moisturizer, how does your skin react?',
    options: [
      { value: 'low', label: 'Usually fine — my skin handles most products well' },
      { value: 'moderate', label: 'Sometimes stings, flushes, or feels a bit reactive' },
      { value: 'high', label: 'Very sensitive — it gets irritated or red easily' },
    ],
  },
  {
    key: 'irritation',
    title: '5. Do you ever feel itching, stinging, or discomfort on your face?',
    options: [
      { value: 'never', label: 'Never — my skin feels calm' },
      { value: 'occasionally', label: 'Occasionally, depending on weather or products' },
      { value: 'frequently', label: 'Frequently — it often feels itchy or uncomfortable' },
    ],
  },
];

const STEPS = [
  'Face Detection',
  'Skin Analysis',
  'Questions',
  'Skin Profile',
  'Routine',
];

const CONCERN_ZONES = {
  Acne: 'Forehead, Cheeks & Chin',
  'Dark Spots': 'Cheeks & Forehead',
  Pigmentation: 'Cheeks & Forehead',
  'Visible Pores': 'T-Zone (Forehead & Cheeks)',
  Redness: 'Cheeks',
  'Under-Eye Darkness': 'Under-Eyes',
  Oiliness: 'T-Zone (Forehead & Chin)',
};

const METRIC_INSIGHTS = {
  Acne: {
    Low: 'Few blemishes detected in this photo. Keep up your gentle daily cleansing.',
    Moderate: 'Some mild breakouts detected. A gentle salicylic acid or niacinamide wash can help keep pores clear.',
    High: 'Noticeable breakouts detected. Focus on non-comedogenic products and targeted blemish care without over-drying.',
  },
  'Dark Spots': {
    Low: 'Skin tone looks even with minimal dark spots—daily sunscreen will help keep it that way.',
    Moderate: 'A few uneven spots detected. Vitamin C and daily SPF 50+ can help even out your tone.',
    High: 'Visible dark spots detected. Consistent sun protection plus tone-evening actives like Vitamin C or alpha arbutin are recommended.',
  },
  Pigmentation: {
    Low: 'Great overall tone uniformity! Keep protecting your skin from UV rays.',
    Moderate: 'Mild uneven tone detected. Daily broad-spectrum sunscreen and gentle tone-evening serums can help.',
    High: 'Noticeable uneven pigmentation detected. Prioritize daily SPF and targeted tone-evening ingredients.',
  },
  'Visible Pores': {
    Low: 'Skin texture looks smooth and refined—great job keeping pores clear.',
    Moderate: 'Slightly visible pores, especially around the T-zone. Niacinamide can help refine texture.',
    High: 'Enlarged or congested pores detected. Gentle exfoliation (BHA) and oil-balancing care can help smooth texture.',
  },
  Redness: {
    Low: 'Calm, balanced skin tone with minimal redness.',
    Moderate: 'Mild redness detected. Soothing ingredients like centella, panthenol, or ceramides can help calm your skin.',
    High: 'Elevated redness detected. Stick to fragrance-free, barrier-repairing products and avoid harsh scrubs.',
  },
  'Under-Eye Darkness': {
    Low: 'Under-eye area looks bright and well-rested!',
    Moderate: 'Mild under-eye shadows detected. Hydration, good sleep, and a gentle caffeine eye serum can help.',
    High: 'Noticeable under-eye darkness detected. Prioritize rest, hydration, and a peptide or caffeine eye cream.',
  },
  Oiliness: {
    Low: 'Balanced surface oil—your skin looks neither too shiny nor too dry.',
    Moderate: 'Moderate shine detected, likely in the T-zone. A lightweight gel moisturizer works well here.',
    High: 'High surface shine detected. Use a gentle foaming cleanser, oil-free moisturizer, and niacinamide to balance oil.',
  },
};

function getMetricInsight(key, level) {
  return (
    METRIC_INSIGHTS[key]?.[level] ||
    (level === 'Low'
      ? 'Looking healthy and balanced.'
      : level === 'Moderate'
        ? 'Mildly noticeable—gentle daily care can help.'
        : 'Elevated level detected—targeted skincare is recommended.')
  );
}

export default function App() {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [dragOver, setDragOver] = useState(false);

  // Step 1 & 2 state
  const [mode, setMode] = useState('upload');
  const [cameraOn, setCameraOn] = useState(false);
  const [analysisData, setAnalysisData] = useState(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  // Step 3 state
  const [answers, setAnswers] = useState({
    tightness: '',
    oiliness: '',
    acneFreq: '',
    sensitivity: '',
    irritation: '',
    age: '25-34',
    sunExposure: 'moderate',
    climate: 'temperate',
  });

  // Step 4 & 5 state
  const [profile, setProfile] = useState(null);
  const [routine, setRoutine] = useState([]);
  const [brandFilter, setBrandFilter] = useState('All');
  const [consentGiven, setConsentGiven] = useState(false);
  const [uploadedFile, setUploadedFile] = useState(null);
  const [loadingStage, setLoadingStage] = useState('');
  const [selectedConcern, setSelectedConcern] = useState(null);
  const [showLowMetrics, setShowLowMetrics] = useState(false);
  const [showExactScores, setShowExactScores] = useState(false);

  const answeredCount = ['tightness', 'oiliness', 'acneFreq', 'sensitivity', 'irritation'].filter(
    (k) => Boolean(answers[k])
  ).length;

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOn(false);
  };

  useEffect(() => {
    if (cameraOn && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [cameraOn]);

  // Auto-capture when a straight, clear face is detected on camera
  useEffect(() => {
    if (!cameraOn || step !== 1) return;
    let cancelled = false;
    let busy = false;

    const timer = setInterval(async () => {
      if (cancelled || busy) return;
      const video = videoRef.current;
      if (!video || !video.videoWidth || !video.videoHeight) return;
      busy = true;
      try {
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        canvas.getContext('2d').drawImage(video, 0, 0);
        const blob = await new Promise((resolve) =>
          canvas.toBlob(resolve, 'image/jpeg', 0.9)
        );
        if (!blob || cancelled) return;
        const data = await analyzeFaceImage(blob);
        if (!cancelled && data.face_detected && !data.quality?.hard_fail) {
          stopCamera();
          setAnalysisData(data);
          setStep(2);
        }
      } catch {
        // Ignore transient frame errors while scanning
      } finally {
        busy = false;
      }
    }, 1400);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [cameraOn, step]);

  const startCamera = async () => {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
      });
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
      setCameraOn(true);
    } catch {
      setError('Could not access camera. Please allow permissions or upload a photo.');
    }
  };

  const handleUpload = async (file) => {
    if (!file) return;
    if (!consentGiven) {
      setError('Please check the consent box below before uploading a photo.');
      return;
    }
    setError('');
    setLoading(true);
    setLoadingStage('Detecting face...');
    const stageTimer = setTimeout(() => {
      setLoadingStage('Mapping 5 facial zones...');
    }, 450);
    setUploadedFile({
      name: file.name || 'captured-selfie.jpg',
      url: URL.createObjectURL(file),
    });
    try {
      const data = await analyzeFaceImage(file);
      setAnalysisData(data);
    } catch (err) {
      setError(err.message);
    } finally {
      clearTimeout(stageTimer);
      setLoading(false);
      setLoadingStage('');
    }
  };

  const removePhoto = () => {
    setUploadedFile(null);
    setAnalysisData(null);
    setError('');
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) handleUpload(file);
  };

  const handleSnap = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setError('Camera is still initializing. Please wait a moment and try again.');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0);
    stopCamera();
    canvas.toBlob((blob) => {
      if (!blob) {
        setError('Could not capture image from camera. Please try again.');
        return;
      }
      handleUpload(blob);
    }, 'image/png');
  };

  const handleSubmitQuiz = async () => {
    if (Object.values(answers).some((v) => !v)) {
      setError('Please answer all 5 questions.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const data = await generateProfileAndRoutine(
        analysisData.metrics,
        answers,
        brandFilter
      );
      setProfile(data.profile);
      setRoutine(data.routine);
      setStep(4);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const resetAll = () => {
    stopCamera();
    setStep(1);
    setAnalysisData(null);
    setProfile(null);
    setRoutine([]);
    setBrandFilter('All');
    setConsentGiven(false);
    setUploadedFile(null);
    setLoadingStage('');
    setError('');
    setAnswers({
      tightness: '',
      oiliness: '',
      acneFreq: '',
      sensitivity: '',
      irritation: '',
    });
  };

  const handleStartOver = () => {
    if (step > 1 || analysisData) {
      if (!window.confirm('Start over? This will clear your current photo, answers, and routine.')) {
        return;
      }
    }
    resetAll();
  };

  const canNavigateTo = (targetStep) => {
    if (targetStep === 1) return true;
    if (targetStep === 2 || targetStep === 3) return Boolean(analysisData);
    if (targetStep === 4 || targetStep === 5) return Boolean(profile);
    return false;
  };

  return (
    <>
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
            </svg>
          </div>
          <span className="brand-title">DermaSense AI</span>
          <span className="brand-tag">
            Step {step} of {STEPS.length} · {STEPS[step - 1]}
          </span>
        </div>
        <button className="btn btn-secondary btn-sm" onClick={handleStartOver} style={{ opacity: 0.85 }}>
          Start Over
        </button>
      </header>

      <main className="container">
        {/* Desktop Stepper */}
        <nav className="stepper" aria-label="Progress">
          {STEPS.map((label, idx) => {
            const num = idx + 1;
            const isActive = step === num;
            const isDone = step > num;
            const clickable = canNavigateTo(num) && !isActive;
            return (
              <div
                key={label}
                className={`step-pill ${isActive ? 'active' : isDone ? 'done' : ''} ${clickable ? 'clickable' : ''}`}
                onClick={() => clickable && setStep(num)}
                role={clickable ? 'button' : undefined}
                tabIndex={clickable ? 0 : undefined}
                onKeyDown={(e) => {
                  if (clickable && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    setStep(num);
                  }
                }}
              >
                <span className="step-num">{isDone ? '✓' : num}</span>
                <span>{label}</span>
              </div>
            );
          })}
        </nav>

        {/* Mobile Progress Bar */}
        <div className="mobile-progress">
          <div className="mobile-progress-top">
            <span>Step {step} of {STEPS.length}: {STEPS[step - 1]}</span>
            <span>{Math.round((step / STEPS.length) * 100)}%</span>
          </div>
          <div className="mobile-progress-bar">
            <div style={{ width: `${(step / STEPS.length) * 100}%` }} />
          </div>
        </div>

        {/* STEP 1 */}
        {step === 1 && (
          <section className="card">
            <h2>Face Detection &amp; Region Mapping</h2>
            <p className="subtitle">
              Upload a well-lit selfie or use your camera. Our AI detects your face and maps your forehead, under-eyes, cheeks, and chin.
            </p>

            <div className="grid-2">
              <div>
                <div className="segmented">
                  <button
                    type="button"
                    className={`seg-btn ${mode === 'upload' ? 'active' : ''}`}
                    onClick={() => {
                      stopCamera();
                      setMode('upload');
                    }}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="17 8 12 3 7 8" />
                      <line x1="12" y1="3" x2="12" y2="15" />
                    </svg>
                    Upload Selfie
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${mode === 'camera' ? 'active' : ''}`}
                    onClick={() => {
                      setMode('camera');
                      if (consentGiven) {
                        startCamera();
                      } else {
                        setError('Please check the consent box below to open the camera.');
                      }
                    }}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
                      <circle cx="12" cy="13" r="3" />
                    </svg>
                    Use Camera
                  </button>
                </div>

                {mode === 'upload' ? (
                  uploadedFile && !loading ? (
                    <div
                      className="upload-box"
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        padding: '12px 14px',
                        textAlign: 'left',
                        gap: 12,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                        <img
                          src={uploadedFile.url}
                          alt="Uploaded preview"
                          style={{
                            width: 48,
                            height: 48,
                            borderRadius: 8,
                            objectFit: 'cover',
                            border: '1px solid var(--border, #dce6e6)',
                            flexShrink: 0,
                          }}
                        />
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontWeight: 600,
                              fontSize: '0.88rem',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {uploadedFile.name}
                          </div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                            Photo uploaded
                          </div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                        <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                          Replace
                          <input
                            type="file"
                            accept="image/*"
                            hidden
                            onChange={(e) => handleUpload(e.target.files[0])}
                          />
                        </label>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={removePhoto}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ) : (
                    <label
                      className={`upload-box ${dragOver ? 'drag-over' : ''}`}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOver(true);
                      }}
                      onDragLeave={() => setDragOver(false)}
                      onDrop={handleDrop}
                    >
                      <div className="upload-icon">
                        {loading ? (
                          <div className="spinner spinner-dark" />
                        ) : (
                          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
                            <circle cx="9" cy="9" r="2" />
                            <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
                          </svg>
                        )}
                      </div>
                      <strong>
                        {loading
                          ? loadingStage || 'Detecting face...'
                          : 'Click or drag & drop a face photo'}
                      </strong>
                      <span style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>
                        Supports JPG, PNG, WEBP
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        hidden
                        disabled={loading}
                        onChange={(e) => handleUpload(e.target.files[0])}
                      />
                    </label>
                  )
                ) : (
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    <button className="btn" onClick={startCamera} disabled={loading || !consentGiven}>
                      Start Camera
                    </button>
                    <button
                      className="btn btn-secondary"
                      onClick={handleSnap}
                      disabled={!cameraOn || loading || !consentGiven}
                    >
                      {loading ? 'Analyzing...' : 'Capture Photo'}
                    </button>
                  </div>
                )}

                <label
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 10,
                    marginTop: 12,
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: 'var(--bg-soft, #f4f8f8)',
                    border: '1px solid var(--border, #dce6e6)',
                    fontSize: '0.84rem',
                    lineHeight: 1.45,
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={consentGiven}
                    onChange={(e) => setConsentGiven(e.target.checked)}
                    style={{ marginTop: 3, accentColor: 'var(--teal, #0d9488)' }}
                  />
                  <span>
                    I consent to my face photo being processed for skin analysis. Photos are processed in memory and not stored permanently.
                  </span>
                </label>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                    gap: 8,
                    marginTop: 12,
                  }}
                >
                  <div style={{ padding: '8px 6px', borderRadius: 8, background: 'var(--bg-soft, #f4f8f8)', border: '1px solid var(--border, #dce6e6)', textAlign: 'center', fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--primary, #0d9488)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ display: 'block', margin: '0 auto 4px' }}>
                      <ellipse cx="12" cy="12" rx="6" ry="8" />
                      <circle cx="9.5" cy="10.5" r="0.8" fill="currentColor" />
                      <circle cx="14.5" cy="10.5" r="0.8" fill="currentColor" />
                      <path d="M10 15c1.2.8 2.8.8 4 0" />
                    </svg>
                    Straight face
                  </div>
                  <div style={{ padding: '8px 6px', borderRadius: 8, background: 'var(--bg-soft, #f4f8f8)', border: '1px solid var(--border, #dce6e6)', textAlign: 'center', fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--primary, #0d9488)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ display: 'block', margin: '0 auto 4px' }}>
                      <circle cx="12" cy="12" r="4" />
                      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
                    </svg>
                    Natural daylight
                  </div>
                  <div style={{ padding: '8px 6px', borderRadius: 8, background: 'var(--bg-soft, #f4f8f8)', border: '1px solid var(--border, #dce6e6)', textAlign: 'center', fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--primary, #0d9488)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ display: 'block', margin: '0 auto 4px' }}>
                      <path d="M7 11a5 5 0 0 1 10 0v2a5 5 0 0 1-10 0v-2Z" />
                      <path d="M5 9c1-3 3.5-5 7-5s6 2 7 5" />
                    </svg>
                    Hair off face
                  </div>
                  <div style={{ padding: '8px 6px', borderRadius: 8, background: 'var(--bg-soft, #f4f8f8)', border: '1px solid var(--border, #dce6e6)', textAlign: 'center', fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--primary, #0d9488)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ display: 'block', margin: '0 auto 4px' }}>
                      <circle cx="12" cy="12" r="8" />
                      <path d="M9 12l2 2 4-4" />
                    </svg>
                    No makeup
                  </div>
                </div>

                {analysisData && (
                  <div
                    className={`alert ${
                      analysisData.face_detected && !analysisData.quality?.hard_fail
                        ? 'alert-ok'
                        : 'alert-warn'
                    }`}
                  >
                    <strong>
                      {analysisData.face_detected
                        ? 'Face detected & 5 zones (6 areas) mapped.'
                        : 'No clear face detected — please retake facing the camera.'}
                    </strong>
                    {analysisData.quality.warnings.map((w) => (
                      <div key={w} style={{ marginTop: 4 }}>
                        • {w}
                      </div>
                    ))}
                  </div>
                )}

                <div
              className="q-block"
              style={{
                background: 'var(--bg-soft, #f4f8f8)',
                border: '1px solid var(--border, #dce6e6)',
                borderRadius: 12,
                padding: '14px 16px',
              }}
            >
              <strong>Lifestyle &amp; Age Context (Optional)</strong>
              <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: 2, marginBottom: 12 }}>
                Helps us tailor actives, SPF guidance, and age-appropriate recommendations.
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: 12,
                }}
              >
                <label style={{ fontSize: '0.84rem', display: 'grid', gap: 4 }}>
                  <span style={{ fontWeight: 600 }}>Age group</span>
                  <select
                    value={answers.age}
                    onChange={(e) => setAnswers({ ...answers, age: e.target.value })}
                    style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border, #dce6e6)' }}
                  >
                    <option value="under-18">Under 18</option>
                    <option value="18-24">18–24</option>
                    <option value="25-34">25–34</option>
                    <option value="35-44">35–44</option>
                    <option value="45+">45+</option>
                  </select>
                </label>
                <label style={{ fontSize: '0.84rem', display: 'grid', gap: 4 }}>
                  <span style={{ fontWeight: 600 }}>Daily sun exposure</span>
                  <select
                    value={answers.sunExposure}
                    onChange={(e) => setAnswers({ ...answers, sunExposure: e.target.value })}
                    style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border, #dce6e6)' }}
                  >
                    <option value="low">Mostly indoors</option>
                    <option value="moderate">1–2 hours outdoors</option>
                    <option value="high">3+ hours outdoors</option>
                  </select>
                </label>
                <label style={{ fontSize: '0.84rem', display: 'grid', gap: 4 }}>
                  <span style={{ fontWeight: 600 }}>Local climate</span>
                  <select
                    value={answers.climate}
                    onChange={(e) => setAnswers({ ...answers, climate: e.target.value })}
                    style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border, #dce6e6)' }}
                  >
                    <option value="humid">Humid / Coastal</option>
                    <option value="dry">Hot &amp; Dry</option>
                    <option value="temperate">Temperate / AC</option>
                  </select>
                </label>
              </div>
            </div>

            {error && <div className="alert alert-err">{error}</div>}
              </div>

              <div className="stage">
                {cameraOn ? (
                  <video ref={videoRef} autoPlay playsInline />
                ) : analysisData ? (
                  <div style={{ width: '100%' }}>
                    <img
                      src={analysisData.annotated_image}
                      alt="Detected facial zones: Forehead, Under-eyes, Cheeks, and Chin"
                    />
                    <div
                      style={{
                        display: 'flex',
                        gap: 12,
                        flexWrap: 'wrap',
                        justifyContent: 'center',
                        marginTop: 10,
                        fontSize: '0.78rem',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <span style={{ width: 10, height: 10, borderRadius: 3, background: '#78d25a', display: 'inline-block' }} />
                        Forehead
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <span style={{ width: 10, height: 10, borderRadius: 3, background: '#fadc3c', display: 'inline-block' }} />
                        Under-eyes
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <span style={{ width: 10, height: 10, borderRadius: 3, background: '#fa9146', display: 'inline-block' }} />
                        Cheeks &amp; Chin
                      </span>
                    </div>
                  </div>
                ) : (
                  <div
                    className="stage-empty"
                    role={mode === 'camera' ? 'button' : undefined}
                    tabIndex={mode === 'camera' ? 0 : undefined}
                    style={mode === 'camera' ? { cursor: 'pointer' } : undefined}
                    onClick={() => {
                      if (mode !== 'camera') return;
                      if (!consentGiven) {
                        setError('Please check the consent box below to open the camera.');
                        return;
                      }
                      startCamera();
                    }}
                    onKeyDown={(e) => {
                      if (mode === 'camera' && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        if (!consentGiven) {
                          setError('Please check the consent box below to open the camera.');
                          return;
                        }
                        startCamera();
                      }
                    }}
                  >
                    <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M3 7V5a2 2 0 0 1 2-2h2" />
                      <path d="M17 3h2a2 2 0 0 1 2 2v2" />
                      <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
                      <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
                      <circle cx="12" cy="10" r="3" />
                      <path d="M7 18a5 5 0 0 1 10 0" />
                    </svg>
                    <span>
                      {mode === 'camera'
                        ? 'Click here to open camera'
                        : 'Face bounding box & mapped zones will appear here'}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="actions">
              <span style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>
                {!analysisData
                  ? 'Upload a photo to continue'
                  : !analysisData.face_detected || analysisData.quality?.hard_fail
                  ? 'Retake photo to pass quality check'
                  : ''}
              </span>
              <button
                className="btn"
                disabled={
                  !analysisData ||
                  loading ||
                  !analysisData.face_detected ||
                  Boolean(analysisData.quality?.hard_fail)
                }
                onClick={() => setStep(2)}
              >
                View AI Skin Analysis →
              </button>
            </div>
          </section>
        )}

        {/* STEP 2 */}
        {step === 2 && analysisData && (
          <section className="card">
            <h2>AI Skin Analysis</h2>
            <p className="subtitle">
              Results detected across your mapped facial zones.
            </p>

            <div className="grid-2" style={{ alignItems: 'start' }}>
              <div className="stage" style={{ position: 'sticky', top: 84, alignSelf: 'start', flexDirection: 'column', gap: 10 }}>
                <img src={analysisData.annotated_image} alt="Analyzed face" />
                {selectedConcern && (
                  <div
                    style={{
                      padding: '8px 12px',
                      borderRadius: 8,
                      background: 'rgba(13, 148, 136, 0.14)',
                      border: '1px solid rgba(13, 148, 136, 0.35)',
                      color: '#e2f1ef',
                      fontSize: '0.82rem',
                      textAlign: 'center',
                      width: '100%',
                    }}
                  >
                    <strong>{selectedConcern}:</strong> mostly{' '}
                    {CONCERN_ZONES[selectedConcern] || 'mapped facial zones'}
                  </div>
                )}
              </div>
              <div style={{ display: 'grid', gap: 12 }}>
                <div className="alert alert-ok" style={{ marginTop: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <strong>
                      {(() => {
                        const top = [...analysisData.metrics]
                          .sort((a, b) => b.score - a.score)
                          .filter((m) => m.score >= 35)
                          .slice(0, 2)
                          .map((m) => m.label);
                        return top.length > 0
                          ? `Your top focus areas: ${top.join(' and ')}`
                          : 'Summary: No major concerns flagged in this photo';
                      })()}
                    </strong>
                    <span style={{ fontSize: '0.78rem', fontWeight: 600, padding: '2px 8px', borderRadius: 999, background: 'rgba(255,255,255,0.7)' }}>
                      Confidence: {analysisData.quality?.warnings?.length ? 'Medium' : 'High'}
                    </span>
                  </div>
                  {analysisData.quality?.warnings?.length > 0 && (
                    <div style={{ marginTop: 4, fontSize: '0.82rem', color: '#92400e' }}>
                      Some areas were harder to assess clearly — retake in natural daylight for best accuracy.
                    </div>
                  )}
                  <div style={{ marginTop: 6, display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem', opacity: 0.9 }}>
                    <span>Tap any concern to see its driving facial zones</span>
                    <button
                      type="button"
                      onClick={() => setShowExactScores((v) => !v)}
                      style={{ background: 'none', border: 'none', color: 'var(--primary)', fontWeight: 600, cursor: 'pointer', padding: 0, fontSize: '0.8rem' }}
                    >
                      {showExactScores ? 'Hide numbers' : 'Show exact scores'}
                    </button>
                  </div>
                </div>
                {(() => {
                  const focusMetrics = analysisData.metrics.filter((m) => m.score >= 35);
                  const lowMetrics = analysisData.metrics.filter((m) => m.score < 35);
                  const renderCard = (m) => {
                    const lvl = m.level.toLowerCase();
                    const barColor =
                      lvl === 'high' ? '#e06c53' : lvl === 'moderate' ? '#d97706' : '#0d9488';
                    const isSelected = selectedConcern === m.label;
                    return (
                      <div
                        className="metric-card"
                        key={m.key}
                        onClick={() => setSelectedConcern(isSelected ? null : m.label)}
                        style={{
                          cursor: 'pointer',
                          borderColor: isSelected ? barColor : undefined,
                          boxShadow: isSelected ? `0 0 0 2px ${barColor}22` : undefined,
                        }}
                      >
                        <div className="metric-top">
                          <span style={{ fontSize: '1.05rem', fontWeight: 600 }}>{m.label}</span>
                          <span
                            className={`metric-badge badge-${lvl}`}
                            style={{
                              background:
                                lvl === 'high'
                                  ? '#fef2f2'
                                  : lvl === 'moderate'
                                  ? '#fffbeb'
                                  : '#f0fdfa',
                              color: barColor,
                              border: `1px solid ${barColor}33`,
                            }}
                          >
                            {m.level}
                            {showExactScores ? ` · ${m.score}/100` : ''}
                          </span>
                        </div>
                        <div
                          className={`bar bar-${lvl}`}
                          role="meter"
                          aria-valuenow={m.score}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-label={`${m.label} score`}
                        >
                          <div style={{ width: `${m.score}%`, background: barColor }} />
                        </div>
                        <p className="metric-note" style={{ fontSize: '0.92rem', fontWeight: 400, color: 'var(--text-secondary)' }}>
                          {getMetricInsight(m.key, m.level)}
                          {m.key === 'Oiliness' && m.score >= 60 && (
                            <span style={{ display: 'block', marginTop: 4, fontSize: '0.78rem', color: 'var(--muted)' }}>
                              Note: Surface shine can read high in warm or flash light — your Questions answers will balance this.
                            </span>
                          )}
                        </p>
                      </div>
                    );
                  };

                  return (
                    <>
                      {focusMetrics.map(renderCard)}
                      {lowMetrics.length > 0 && (
                        <div>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => setShowLowMetrics((v) => !v)}
                            style={{ width: '100%', justifyContent: 'space-between' }}
                          >
                            <span>Looking good ({lowMetrics.length} low-concern areas)</span>
                            <span>{showLowMetrics ? 'Hide ▲' : 'Show ▼'}</span>
                          </button>
                          {showLowMetrics && (
                            <div style={{ display: 'grid', gap: 10, marginTop: 10 }}>
                              {lowMetrics.map(renderCard)}
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  );
                })()}
                <div style={{ fontSize: '0.78rem', color: 'var(--muted)', padding: '6px 2px' }}>
                  <strong>Medical note:</strong> This is a cosmetic skin-care guide, not a diagnosis. See a dermatologist if you have painful cystic acne, sudden skin changes, or persistent itching.
                </div>
              </div>
            </div>

            <div className="actions">
              <button
                className="btn btn-secondary"
                onClick={() => setStep(1)}
              >
                ← Back
              </button>
              <button className="btn" onClick={() => setStep(3)}>
                Answer Skin Questions →
              </button>
            </div>
          </section>
        )}

        {/* STEP 3 */}
        {step === 3 && (
          <section className="card">
            <h2>Tell Us What the Camera Can&apos;t See</h2>
            <p className="subtitle">
              A photo can&apos;t feel how your skin reacts or changes over the day. Answer these 5 quick questions so we can tailor your routine.
            </p>

            <div className="quiz-progress">
              <span>{answeredCount} of {QUESTIONS.length} answered</span>
            </div>

            {QUESTIONS.map((q) => (
              <div className="q-block" key={q.key}>
                <strong>{q.title}</strong>
                <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: 2, marginBottom: 8 }}>
                  What the camera can&apos;t see: how your skin feels and behaves over the day.
                </div>
                <div
                  className="q-opts"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                    gap: 10,
                  }}
                >
                  {q.options.map((opt) => (
                    <label
                      key={opt.value}
                      className={`opt ${
                        answers[q.key] === opt.value ? 'selected' : ''
                      }`}
                    >
                      <input
                        type="radio"
                        name={q.key}
                        checked={answers[q.key] === opt.value}
                        onChange={() =>
                          setAnswers({ ...answers, [q.key]: opt.value })
                        }
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            ))}

            <div
              className="q-block"
              style={{
                background: 'var(--bg-soft, #f4f8f8)',
                border: '1px solid var(--border, #dce6e6)',
                borderRadius: 12,
                padding: '14px 16px',
              }}
            >
              <strong>Lifestyle &amp; Age Context (Optional)</strong>
              <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: 2, marginBottom: 12 }}>
                Helps us tailor actives, SPF guidance, and age-appropriate recommendations.
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: 12,
                }}
              >
                <label style={{ fontSize: '0.84rem', display: 'grid', gap: 4 }}>
                  <span style={{ fontWeight: 600 }}>Age group</span>
                  <select
                    value={answers.age}
                    onChange={(e) => setAnswers({ ...answers, age: e.target.value })}
                    style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border, #dce6e6)' }}
                  >
                    <option value="under-18">Under 18</option>
                    <option value="18-24">18–24</option>
                    <option value="25-34">25–34</option>
                    <option value="35-44">35–44</option>
                    <option value="45+">45+</option>
                  </select>
                </label>
                <label style={{ fontSize: '0.84rem', display: 'grid', gap: 4 }}>
                  <span style={{ fontWeight: 600 }}>Daily sun exposure</span>
                  <select
                    value={answers.sunExposure}
                    onChange={(e) => setAnswers({ ...answers, sunExposure: e.target.value })}
                    style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border, #dce6e6)' }}
                  >
                    <option value="low">Mostly indoors</option>
                    <option value="moderate">1–2 hours outdoors</option>
                    <option value="high">3+ hours outdoors</option>
                  </select>
                </label>
                <label style={{ fontSize: '0.84rem', display: 'grid', gap: 4 }}>
                  <span style={{ fontWeight: 600 }}>Local climate</span>
                  <select
                    value={answers.climate}
                    onChange={(e) => setAnswers({ ...answers, climate: e.target.value })}
                    style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border, #dce6e6)' }}
                  >
                    <option value="humid">Humid / Coastal</option>
                    <option value="dry">Hot &amp; Dry</option>
                    <option value="temperate">Temperate / AC</option>
                  </select>
                </label>
              </div>
            </div>

            {error && <div className="alert alert-err">{error}</div>}

            <div className="actions">
              <button
                className="btn btn-secondary"
                onClick={() => setStep(2)}
              >
                ← Back
              </button>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                {answeredCount < 5 && (
                  <span style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>
                    {5 - answeredCount} question{5 - answeredCount === 1 ? '' : 's'} remaining
                  </span>
                )}
                <button
                  className="btn"
                  disabled={loading || answeredCount < 5}
                  onClick={handleSubmitQuiz}
                >
                  {loading ? (
                    <>
                      <div className="spinner" />
                      Generating...
                    </>
                  ) : (
                    'Generate Skin Profile →'
                  )}
                </button>
              </div>
            </div>
          </section>
        )}

        {/* STEP 4 */}
        {step === 4 && profile && (
          <section className="card">
            <h2>Your Personalized Skin Profile</h2>
            <p className="subtitle">
              A summary of your skin, based on your photo and how your skin feels day-to-day.
            </p>

            <div className="hero-profile">
              <div>
                <div className="hero-label">Skin Type</div>
                <div className="hero-value">{profile.skin_type}</div>
              </div>
              <div>
                <div className="hero-label">Primary Concerns</div>
                <div className="hero-value">
                  {profile.concerns.slice(0, 2).join(' & ')}
                </div>
              </div>
              <div>
                <div className="hero-label">Sensitivity</div>
                <div className="hero-value">{profile.sensitivity}</div>
              </div>
            </div>

            {profile.how_we_decided && (
              <div
                style={{
                  marginBottom: 18,
                  padding: '12px 14px',
                  borderRadius: 10,
                  background: 'var(--bg-soft, #f4f8f8)',
                  border: '1px solid var(--border, #dce6e6)',
                  fontSize: '0.86rem',
                  color: 'var(--text-secondary)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <span>
                  <strong style={{ color: 'var(--text)' }}>How we decided:</strong>{' '}
                  {profile.how_we_decided}
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setStep(3)}
                >
                  Adjust answers
                </button>
              </div>
            )}

            <div className="grid-2" style={{ alignItems: 'start' }}>
              <div style={{ display: 'grid', gap: 16 }}>
                <div className="metric-card" style={{ borderLeft: '4px solid var(--primary, #0d9488)' }}>
                  <strong style={{ fontSize: '1.02rem' }}>Identified Concerns</strong>
                  <div className="chips" style={{ marginTop: 10 }}>
                    {profile.concerns.map((c) => (
                      <span className="chip" key={c}>
                        {c}
                      </span>
                    ))}
                  </div>
                </div>

                {profile.strengths && profile.strengths.length > 0 && (
                  <div className="metric-card" style={{ borderLeft: '4px solid #10b981', background: '#f6fef9' }}>
                    <strong style={{ fontSize: '1.02rem', color: '#065f46' }}>
                      What&apos;s Looking Good on Your Skin
                    </strong>
                    <ul style={{ margin: '10px 0 0 0', paddingLeft: 0, listStyle: 'none', color: '#065f46', fontSize: '0.88rem', display: 'grid', gap: 6 }}>
                      {profile.strengths.map((s) => (
                        <li key={s} style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                          <span aria-hidden="true" style={{ fontWeight: 700 }}>✓</span>
                          <span>{s}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <div className="metric-card" style={{ borderLeft: '4px solid #0284c7' }}>
                <strong style={{ fontSize: '1.02rem' }}>Recommended Ingredients</strong>
                <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: 8, marginBottom: 4 }}>
                  Start with (core actives):
                </div>
                <div className="chips">
                  {profile.recommended_actives.slice(0, 2).map((a) => (
                    <span className="chip" key={a} style={{ fontWeight: 600 }}>
                      {a}
                    </span>
                  ))}
                </div>
                {profile.recommended_actives.length > 2 && (
                  <>
                    <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: 12, marginBottom: 4 }}>
                      Add later (optional):
                    </div>
                    <div className="chips">
                      {profile.recommended_actives.slice(2).map((a) => (
                        <span className="chip" key={a} style={{ opacity: 0.85 }}>
                          {a}
                        </span>
                      ))}
                    </div>
                  </>
                )}
                <div
                  style={{
                    fontSize: '0.78rem',
                    color: '#92400e',
                    background: '#fffbeb',
                    border: '1px solid #fde68a',
                    borderRadius: 8,
                    padding: '8px 10px',
                    marginTop: 12,
                  }}
                >
                  <strong>Avoid combining at once:</strong> Don&apos;t layer strong exfoliating acids (AHA/BHA) with Retinoids or high-strength Vitamin C in the same application.
                </div>
              </div>
            </div>

            {profile.biological_insights &&
              profile.biological_insights.length > 0 && (
                <div style={{ marginTop: 24 }}>
                  <h3 className="section-title">
                    What&apos;s Happening &amp; How to Care for It
                  </h3>
                  <div style={{ display: 'grid', gap: 12 }}>
                    {profile.biological_insights.map((bio) => (
                      <div className="metric-card" key={bio.id}>
                        <div style={{ marginBottom: 6 }}>
                          <strong>{bio.skin_concern}</strong>
                        </div>
                        <p
                          style={{
                            fontSize: '0.88rem',
                            color: 'var(--text-secondary)',
                            marginBottom: 4,
                          }}
                        >
                          <strong>Why it happens:</strong>{' '}
                          {bio.simple_cause || bio.biological_cause}
                        </p>
                        <p style={{ fontSize: '0.88rem', color: 'var(--text)' }}>
                          <strong>What helps:</strong>{' '}
                          {bio.simple_help || bio.biological_target}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            <div className="actions">
              <button
                className="btn btn-secondary"
                onClick={() => setStep(3)}
              >
                ← Edit Answers
              </button>
              <button className="btn" onClick={() => setStep(5)}>
                View Recommended Routine →
              </button>
            </div>
          </section>
        )}

        {/* STEP 5 */}
        {step === 5 && (
          <section className="card">
            <h2>Recommended Routine</h2>
            <p className="subtitle">
              Personalized 4-step routine matched to your skin profile—with approximate Indian retail prices.
            </p>

            {profile?.daily_routine && (
              <div style={{ marginBottom: 28 }}>
                <h3 className="section-title">Your Daily Routine (Start Tomorrow Morning)</h3>
                {profile.daily_routine.timeline && (
                  <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginBottom: 12 }}>
                    <strong>What to expect:</strong> {profile.daily_routine.timeline}
                  </p>
                )}
                <div className="grid-2">
                  <div className="metric-card">
                    <strong>Morning Routine (AM)</strong>
                    <ol style={{ margin: '10px 0 0 18px', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                      {profile.daily_routine.morning.map((item) => (
                        <li key={item} style={{ marginBottom: 6 }}>{item}</li>
                      ))}
                    </ol>
                  </div>
                  <div className="metric-card">
                    <strong>Evening Routine (PM)</strong>
                    <ol style={{ margin: '10px 0 0 18px', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                      {profile.daily_routine.evening.map((item) => (
                        <li key={item} style={{ marginBottom: 6 }}>{item}</li>
                      ))}
                    </ol>
                  </div>
                </div>
              </div>
            )}

            <h3 className="section-title">Recommended Products</h3>
            <div className="grid-2">
              {routine.map((p) => (
                <div className="product-card" key={p.id}>
                  <span className="product-cat">{p.category}</span>
                  <div className="product-name">{p.name}</div>
                  <div style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
                    <strong>Key Actives:</strong> {p.actives.join(', ')}
                  </div>
                  <div className="why-box">
                    <strong>Why it fits:</strong> {p.why}
                  </div>
                  <div className="product-footer">
                    <span>Approx. {p.price}</span>
                    <span style={{ color: 'var(--primary)' }}>
                      {p.category === 'Sunscreen' ? 'SPF 50, PA+++ · Reapply every 2–3h outdoors' : p.skin_types.join(', ')}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {profile?.diet_chart && profile.diet_chart.length > 0 && (
              <div style={{ marginTop: 28 }}>
                <h3 className="section-title">Recommended Diet Chart</h3>
                <div className="grid-2">
                  {profile.diet_chart.map((row) => (
                    <div className="metric-card" key={row.focus}>
                      <strong>{row.focus}</strong>
                      <p style={{ fontSize: '0.88rem', color: 'var(--text)', margin: '6px 0 4px' }}>
                        <strong>Eat / Drink:</strong> {row.foods}
                      </p>
                      <p style={{ fontSize: '0.85rem', color: 'var(--muted)', margin: 0 }}>
                        <strong>Why it helps:</strong> {row.why}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {routine.length > 0 && (
              <div
                style={{
                  marginTop: 18,
                  padding: '12px 14px',
                  borderRadius: 10,
                  background: 'var(--bg-soft, #f4f8f8)',
                  border: '1px solid var(--border, #dce6e6)',
                  fontSize: '0.88rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 8,
                  }}
                >
                  <span>
                    <strong>Estimated 4-step routine total:</strong>{' '}
                    ₹
                    {routine
                      .reduce((sum, item) => {
                        const num = parseInt(String(item.price || '').replace(/[^\d]/g, ''), 10);
                        return sum + (Number.isFinite(num) ? num : 0);
                      }, 0)
                      .toLocaleString('en-IN')}
                  </span>
                  <span style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>
                    4 steps · Patch-test new products first
                  </span>
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  <strong>Budget alternative:</strong> To lower cost, swap any step for a pharmacy/mass-market option with the same key actives (around ₹1,200–₹1,800 total).
                </div>
              </div>
            )}

            <div className="alert alert-warn" style={{ marginTop: 16 }}>
              <strong>When to see a dermatologist:</strong> Seek professional care if you have painful cystic acne, sudden skin changes, or persistent itching. Cosmetic skincare guidance only—not a medical diagnosis.
            </div>

            <div className="actions" style={{ flexWrap: 'wrap', gap: 10 }}>
              <button
                className="btn btn-secondary"
                onClick={() => setStep(4)}
              >
                ← Back to Profile
              </button>
              <button className="btn" onClick={() => window.print()}>
                Print / Save PDF
              </button>
              <a
                className="btn btn-secondary"
                href={`https://wa.me/?text=${encodeURIComponent(
                  `My DermaSense Skincare Routine:\n\n` +
                    `Morning (AM):\n${(profile?.daily_routine?.morning || []).map((s, i) => `${i + 1}. ${s}`).join('\n')}\n\n` +
                    `Evening (PM):\n${(profile?.daily_routine?.evening || []).map((s, i) => `${i + 1}. ${s}`).join('\n')}\n\n` +
                    `Products:\n${routine.map((p) => `- ${p.category}: ${p.name} (${p.price})`).join('\n')}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                style={{ textDecoration: 'none' }}
              >
                Share on WhatsApp
              </a>
              <a
                className="btn btn-secondary"
                href={`mailto:?subject=${encodeURIComponent('My DermaSense Skincare Routine')}&body=${encodeURIComponent(
                  `Morning (AM):\n${(profile?.daily_routine?.morning || []).map((s, i) => `${i + 1}. ${s}`).join('\n')}\n\n` +
                    `Evening (PM):\n${(profile?.daily_routine?.evening || []).map((s, i) => `${i + 1}. ${s}`).join('\n')}\n\n` +
                    `Products:\n${routine.map((p) => `- ${p.category}: ${p.name} (${p.price})`).join('\n')}`
                )}`}
                style={{ textDecoration: 'none' }}
              >
                Email Routine
              </a>
              <button
                className="btn btn-secondary"
                onClick={() => {
                  const ics = [
                    'BEGIN:VCALENDAR',
                    'VERSION:2.0',
                    'PRODID:-//DermaSense//Routine Reminder//EN',
                    'BEGIN:VEVENT',
                    'SUMMARY:Morning Skincare Routine + SPF 50',
                    'DESCRIPTION:Cleanser, targeted serum, moisturizer, and broad-spectrum SPF 50 PA+++.',
                    'DTSTART;VALUE=DATE:' + new Date().toISOString().slice(0, 10).replace(/-/g, ''),
                    'RRULE:FREQ=DAILY',
                    'END:VEVENT',
                    'END:VCALENDAR',
                  ].join('\r\n');
                  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'dermasense-daily-reminder.ics';
                  a.click();
                  URL.revokeObjectURL(url);
                }}
              >
                Daily Reminder (.ics)
              </button>
            </div>
          </section>
        )}
      </main>
    </>
  );
}
