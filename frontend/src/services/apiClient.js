/**
 * TerraSpectra Enterprise API Client & Telemetry Service
 * Provides typed HTTP communication, caching, error handling, and WebSocket/SSE hooks.
 */

const API_BASE = '/api';

export class TerraSpectraApiClient {
  /**
   * Fetch health and system capabilities
   */
  static async getHealth() {
    try {
      const response = await fetch(`${API_BASE}/health`);
      if (!response.ok) throw new Error(`HTTP ${response.status}: Failed to reach API health`);
      return await response.json();
    } catch (err) {
      console.error('[TerraSpectraAPI] Health check error:', err);
      return { status: 'offline', error: err.message };
    }
  }

  /**
   * Upload and process a hyperspectral hypercube (.npy, .hdr + .raw, .tif)
   * @param {File} dataFile - Primary hyperspectral cube file
   * @param {File|null} headerFile - Optional ENVI header file
   * @param {string} cropType - Agronomic crop specimen name
   * @param {Function} onProgress - Optional upload progress callback
   */
  static async uploadAndAnalyzeHypercube(dataFile, headerFile = null, cropType = 'Wheat (Triticum aestivum)', onProgress = null) {
    if (!dataFile) throw new Error('Data file is required for hyperspectral ingestion');

    const formData = new FormData();
    formData.append('file', dataFile);
    formData.append('crop_type', cropType);
    if (headerFile) {
      formData.append('header_file', headerFile);
    }

    const response = await fetch(`${API_BASE}/v1/hyperspectral/upload`, {
      method: 'POST',
      body: formData
    });

    if (!response.ok) {
      let detailMsg = `HTTP ${response.status} Error`;
      try {
        const errJson = await response.json();
        detailMsg = errJson.detail || detailMsg;
      } catch (_) {}
      throw new Error(detailMsg);
    }

    return await response.json();
  }

  /**
   * Fetch 7-day disease risk projection
   */
  static async getDiseaseRiskForecast(cropType = 'Wheat (Triticum aestivum)', stressScore = 0.42, lat = 16.7050, lon = 74.2433) {
    const url = `${API_BASE}/forecasting/disease-risk?crop_type=${encodeURIComponent(cropType)}&stress_score=${stressScore}&lat=${lat}&lon=${lon}`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Failed to load forecast: HTTP ${response.status}`);
    return await response.json();
  }

  /**
   * Fetch georeferenced risk heatmap GeoJSON
   */
  static async getGeospatialHeatmap(stressScore = 0.45, cropType = 'Wheat (Triticum aestivum)') {
    const url = `${API_BASE}/geospatial/heatmap?stress_score=${stressScore}&crop_type=${encodeURIComponent(cropType)}`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Failed to load heatmap: HTTP ${response.status}`);
    return await response.json();
  }

  /**
   * Fetch research analytics, confusion matrices, and model accuracy
   */
  static async getResearchAnalytics() {
    const response = await fetch(`${API_BASE}/research/analytics`);
    if (!response.ok) throw new Error(`Failed to load analytics: HTTP ${response.status}`);
    return await response.json();
  }

  /**
   * Fetch comparative deep learning benchmarks
   */
  static async getModelMetrics() {
    const response = await fetch(`${API_BASE}/v1/models/metrics`);
    if (!response.ok) throw new Error(`Failed to load model metrics: HTTP ${response.status}`);
    return await response.json();
  }

  /**
   * Export comprehensive scientific report as CSV
   */
  static async downloadCSVReport() {
    const response = await fetch(`${API_BASE}/reports/export-csv`);
    if (!response.ok) throw new Error('Failed to generate CSV export');
    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `TerraSpectra_Diagnostic_Report_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
    return true;
  }
}

export default TerraSpectraApiClient;
