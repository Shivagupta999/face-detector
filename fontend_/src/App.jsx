import { useRef, useState } from 'react';
import { analyzeFaceImage, generateProfileAndRoutine } from './api';

const QUESTIONS = [
  {
    key: 'tightness',
    title: '1. Does your skin feel tight after washing?',
    options: [
      { value: 'never', label: 'Never / Comfortable' },
      { value: 'sometimes', label: 'Slightly tight' },
      { value: 'always', label: 'Yes, very tight' },
    ],
  },
  {
    key: 'oiliness',
    title: '2. Does your face become oily during the day?',
    options: [
      { value: 'rarely', label: 'Rarely / Stays matte' },
      { value: 'tzone', label: 'Only in T-zone' },
      { value: 'allover', label: 'Yes, all over' },
    ],
  },
  {
    key: 'acneFreq',
    title: '3. Do you frequently experience acne or pimples?',
    options: [
      { value: 'rarely', label: 'Rarely' },
      { value: 'occasionally', label: 'Occasionally' },
      { value: 'frequently', label: 'Frequently' },
    ],
  },
  {
    key: 'sensitivity',
    title: '4. Is your skin sensitive to skincare products?',
    options: [
      { value: 'low', label: 'Not sensitive' },
      { value: 'moderate', label: 'Moderately sensitive' },
      { value: 'high', label: 'Very sensitive' },
    ],
  },
  {
    key: 'irritation',
    title: '5. Do you experience itching or irritation?',
    options: [
      { value: 'never', label: 'Never' },
      { value: 'occasionally', label: 'Occasionally' },
      { value: 'frequently', label: 'Frequently' },
    ],
  },
];

export default function App() {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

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
  });

  // Step 4 & 5 state
  const [profile, setProfile] = useState(null);
  const [routine, setRoutine] = useState([]);
  const [brandFilter, setBrandFilter] = useState('All');
  const [brands, setBrands] = useState([
    'All',
    'Minimalist',
    'Cetaphil',
    'The Derma Co',
    'Dot & Key',
  ]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOn(false);
  };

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
    setError('');
    setLoading(true);
    try {
      const data = await analyzeFaceImage(file);
      setAnalysisData(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSnap = async () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0);
    stopCamera();
    canvas.toBlob((blob) => handleUpload(blob), 'image/png');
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
      if (data.available_brands) setBrands(data.available_brands);
      setStep(4);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleBrandChange = async (brand) => {
    setBrandFilter(brand);
    setLoading(true);
    try {
      const data = await generateProfileAndRoutine(
        analysisData.metrics,
        answers,
        brand
      );
      setRoutine(data.routine);
      if (data.available_brands) setBrands(data.available_brands);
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
    setError('');
    setAnswers({
      tightness: '',
      oiliness: '',
      acneFreq: '',
      sensitivity: '',
      irritation: '',
    });
  };

  return (
    <>
      <header className="topbar">
        <div className="brand">DermaSense AI (Full-Stack)</div>
        <button className="btn btn-secondary" onClick={resetAll}>
          Start Over
        </button>
      </header>

      <main className="container">
        <div className="stepper">
          {[
            '1. Face Detection',
            '2. Skin Analysis',
            '3. Questions',
            '4. Skin Profile',
            '5. Products',
          ].map((label, idx) => (
            <div
              key={label}
              className={`step-pill ${
                step === idx + 1 ? 'active' : step > idx + 1 ? 'done' : ''
              }`}
            >
              {label}
            </div>
          ))}
        </div>

        {/* STEP 1 */}
        {step === 1 && (
          <section className="card">
            <h2>Step 1: Face Detection & Region Mapping</h2>
            <p className="subtitle">
              Upload a selfie or use your camera. FastAPI + OpenCV detects your face and maps forehead, under-eyes, cheeks, and chin.
            </p>

            <div className="grid-2">
              <div>
                <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
                  <button
                    className={`btn ${mode === 'upload' ? '' : 'btn-secondary'}`}
                    onClick={() => {
                      stopCamera();
                      setMode('upload');
                    }}
                  >
                    Upload Selfie
                  </button>
                  <button
                    className={`btn ${mode === 'camera' ? '' : 'btn-secondary'}`}
                    onClick={() => setMode('camera')}
                  >
                    Use Camera
                  </button>
                </div>

                {mode === 'upload' ? (
                  <label className="upload-box">
                    <strong>
                      {loading
                        ? 'Analyzing image on server...'
                        : 'Click to upload face photo'}
                    </strong>
                    <div
                      style={{
                        fontSize: '0.85rem',
                        color: 'var(--muted)',
                        marginTop: 4,
                      }}
                    >
                      JPG, PNG, WEBP
                    </div>
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={(e) => handleUpload(e.target.files[0])}
                    />
                  </label>
                ) : (
                  <div style={{ display: 'flex', gap: 10 }}>
                    <button className="btn" onClick={startCamera}>
                      Start Camera
                    </button>
                    <button
                      className="btn btn-secondary"
                      onClick={handleSnap}
                      disabled={!cameraOn}
                    >
                      Capture
                    </button>
                  </div>
                )}

                {analysisData && (
                  <div
                    className={`alert ${
                      analysisData.face_detected ? 'alert-ok' : 'alert-warn'
                    }`}
                  >
                    {analysisData.face_detected
                      ? 'Face detected & 5 regions mapped.'
                      : 'Approximate centered face mapped.'}
                    {analysisData.quality.warnings.map((w) => (
                      <div key={w} style={{ marginTop: 4 }}>
                        • {w}
                      </div>
                    ))}
                  </div>
                )}

                {error && <div className="alert alert-err">{error}</div>}
              </div>

              <div className="stage">
                {cameraOn ? (
                  <video ref={videoRef} autoPlay playsInline />
                ) : analysisData ? (
                  <img
                    src={analysisData.annotated_image}
                    alt="Detected facial regions"
                  />
                ) : (
                  <span>Face bounding box & regions will appear here</span>
                )}
              </div>
            </div>

            <div className="actions">
              <span />
              <button
                className="btn"
                disabled={!analysisData || loading}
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
            <h2>Step 2: AI Skin Analysis</h2>
            <p className="subtitle">
              Results returned by the Python backend across your mapped facial zones.
            </p>

            <div className="grid-2">
              <div className="stage">
                <img src={analysisData.annotated_image} alt="Analyzed face" />
              </div>
              <div style={{ display: 'grid', gap: 12 }}>
                {analysisData.metrics.map((m) => (
                  <div className="metric-card" key={m.key}>
                    <div className="metric-top">
                      <span>{m.label}</span>
                      <span>
                        {m.level} ({m.score}%)
                      </span>
                    </div>
                    <div className="bar">
                      <div style={{ width: `${m.score}%` }} />
                    </div>
                  </div>
                ))}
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
            <h2>Step 3: Skin-Related Questions</h2>
            <p className="subtitle">
              Help refine your skin profile with sensations a camera cannot detect.
            </p>

            {QUESTIONS.map((q) => (
              <div className="q-block" key={q.key}>
                <strong>{q.title}</strong>
                <div className="q-opts">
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
                      {opt.label}
                    </label>
                  ))}
                </div>
              </div>
            ))}

            {error && <div className="alert alert-err">{error}</div>}

            <div className="actions">
              <button
                className="btn btn-secondary"
                onClick={() => setStep(2)}
              >
                ← Back
              </button>
              <button
                className="btn"
                disabled={loading}
                onClick={handleSubmitQuiz}
              >
                {loading ? 'Generating...' : 'Generate Skin Profile →'}
              </button>
            </div>
          </section>
        )}

        {/* STEP 4 */}
        {step === 4 && profile && (
          <section className="card">
            <h2>Step 4: Personalized Skin Profile</h2>
            <p className="subtitle">
              Combined output from computer vision metrics and your questionnaire.
            </p>

            <div className="hero-profile">
              <div>
                <div style={{ fontSize: '0.8rem', opacity: 0.85 }}>
                  SKIN TYPE
                </div>
                <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>
                  {profile.skin_type}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '0.8rem', opacity: 0.85 }}>
                  PRIMARY CONCERNS
                </div>
                <div style={{ fontSize: '1.2rem', fontWeight: 700 }}>
                  {profile.concerns.slice(0, 2).join(' & ')}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '0.8rem', opacity: 0.85 }}>
                  SENSITIVITY
                </div>
                <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>
                  {profile.sensitivity}
                </div>
              </div>
            </div>

            <div className="grid-2">
              <div className="metric-card">
                <strong>Identified Concerns</strong>
                <div className="chips">
                  {profile.concerns.map((c) => (
                    <span className="chip" key={c}>
                      {c}
                    </span>
                  ))}
                </div>
              </div>
              <div className="metric-card">
                <strong>Recommended Ingredients</strong>
                <div className="chips">
                  {profile.recommended_actives.map((a) => (
                    <span className="chip" key={a}>
                      {a}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {profile.biological_insights &&
              profile.biological_insights.length > 0 && (
                <div style={{ marginTop: 20 }}>
                  <h3 style={{ marginBottom: 10 }}>
                    Biological Rationale (From Database)
                  </h3>
                  <div style={{ display: 'grid', gap: 12 }}>
                    {profile.biological_insights.map((bio) => (
                      <div className="metric-card" key={bio.id}>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            marginBottom: 6,
                          }}
                        >
                          <strong>{bio.skin_concern}</strong>
                          <span
                            style={{
                              fontSize: '0.8rem',
                              color: 'var(--primary)',
                              fontWeight: 700,
                            }}
                          >
                            {bio.id}
                          </span>
                        </div>
                        <p
                          style={{
                            fontSize: '0.86rem',
                            color: 'var(--muted)',
                            marginBottom: 4,
                          }}
                        >
                          <strong>Biological Cause:</strong>{' '}
                          {bio.biological_cause}
                        </p>
                        <p
                          style={{
                            fontSize: '0.86rem',
                            color: 'var(--muted)',
                            marginBottom: 4,
                          }}
                        >
                          <strong>Pathways / Cells:</strong>{' '}
                          {bio.cellular_involvement} • {bio.molecular_pathways}
                        </p>
                        <p style={{ fontSize: '0.86rem', color: 'var(--text)' }}>
                          <strong>Target:</strong> {bio.biological_target}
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
                View Recommended Products →
              </button>
            </div>
          </section>
        )}

        {/* STEP 5 */}
        {step === 5 && (
          <section className="card">
            <h2>Step 5: Recommended Products</h2>
            <p className="subtitle">
              Personalized 4-step routine matched from your product & biological databases.
            </p>

            <div className="filters">
              {brands.map((b) => (
                <button
                  key={b}
                  className={`pill ${brandFilter === b ? 'active' : ''}`}
                  onClick={() => handleBrandChange(b)}
                >
                  {b === 'All' ? 'Best Overall Routine' : b}
                </button>
              ))}
            </div>

            <div className="grid-2">
              {routine.map((p) => (
                <div className="product-card" key={p.id}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                    }}
                  >
                    <span style={{ color: 'var(--primary)' }}>
                      {p.category.toUpperCase()}
                    </span>
                    <span style={{ color: 'var(--muted)' }}>{p.brand}</span>
                  </div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 700 }}>
                    {p.name}
                  </div>
                  <div style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
                    Key Actives: {p.actives.join(', ')}
                  </div>
                  <div className="why-box">
                    <strong>Why it fits:</strong> {p.why}
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontWeight: 700,
                      fontSize: '0.9rem',
                    }}
                  >
                    <span>Approx. {p.price}</span>
                    <span style={{ color: 'var(--primary)' }}>
                      {p.skin_types.join(', ')}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="alert alert-warn" style={{ marginTop: 20 }}>
              <strong>Disclaimer:</strong> Cosmetic skincare guidance only—not a medical diagnosis. Patch-test new products before full application.
            </div>

            <div className="actions">
              <button
                className="btn btn-secondary"
                onClick={() => setStep(4)}
              >
                ← Back to Profile
              </button>
              <button className="btn" onClick={() => window.print()}>
                Print Routine
              </button>
            </div>
          </section>
        )}
      </main>
    </>
  );
}