const API_BASE = 'http://localhost:8000';

export async function analyzeFaceImage(fileOrBlob) {
  const formData = new FormData();
  formData.append('file', fileOrBlob, 'selfie.png');

  const res = await fetch(`${API_BASE}/api/analyze-face`, {
    method: 'POST',
    body: formData,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || 'Face analysis request failed.');
  }
  return res.json();
}

export async function generateProfileAndRoutine(metrics, answers, brandFilter = 'All') {
  const res = await fetch(`${API_BASE}/api/profile-and-recommend`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      metrics,
      answers,
      brand_filter: brandFilter,
    }),
  });

  if (!res.ok) {
    throw new Error('Failed to generate skin profile.');
  }
  return res.json();
}