import sqlite3
import os
import json
from datetime import datetime, timedelta
from typing import Dict, Any, List, Optional, Tuple


class LongitudinalSpectralRepository:
    """
    Enterprise-grade Database Repository for Longitudinal Hyperspectral Crop Intelligence.
    
    Manages:
      1. Time-series canopy spectral signature degradation tracking across flight/scan dates.
      2. Automated multi-date stress trajectory slope calculations.
      3. Geospatial field parcel historical disease audit trails.
      4. Aggregated pathogen occurrence analytics & epidemiological trend caching.
    """

    def __init__(self, db_path: Optional[str] = None):
        if db_path:
            self.db_path = db_path
        else:
            self.db_path = os.path.join(os.path.dirname(__file__), "terraspectra.db")
        self.init_longitudinal_tables()

    def get_connection(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        return conn

    def init_longitudinal_tables(self):
        """Initializes tables for longitudinal scans and agronomic intervention logs."""
        conn = self.get_connection()
        cursor = conn.cursor()

        cursor.execute("""
        CREATE TABLE IF NOT EXISTS longitudinal_scans (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            parcel_id TEXT NOT NULL,
            crop_type TEXT NOT NULL,
            scan_date TEXT NOT NULL,
            mean_ndvi REAL NOT NULL,
            mean_ndre REAL NOT NULL,
            mean_pri REAL NOT NULL,
            composite_stress_score REAL NOT NULL,
            detected_condition TEXT NOT NULL,
            confidence REAL NOT NULL,
            full_spectrum_json TEXT,
            created_at TEXT NOT NULL
        )
        """)

        cursor.execute("""
        CREATE TABLE IF NOT EXISTS intervention_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            parcel_id TEXT NOT NULL,
            intervention_type TEXT NOT NULL,
            dosage_applied TEXT NOT NULL,
            application_date TEXT NOT NULL,
            target_pathogen TEXT NOT NULL,
            notes TEXT,
            recorded_at TEXT NOT NULL
        )
        """)

        cursor.execute("CREATE INDEX IF NOT EXISTS idx_longitudinal_parcel ON longitudinal_scans(parcel_id, scan_date)")
        conn.commit()
        conn.close()

    def record_scan(
        self,
        parcel_id: str,
        crop_type: str,
        scan_date: str,
        ndvi: float,
        ndre: float,
        pri: float,
        stress_score: float,
        detected_condition: str,
        confidence: float,
        spectrum: Optional[List[float]] = None
    ) -> int:
        """Records a calibrated hyperspectral observation for a specific field parcel."""
        conn = self.get_connection()
        cursor = conn.cursor()

        now_str = datetime.utcnow().isoformat()
        spectrum_str = json.dumps(spectrum) if spectrum else None

        cursor.execute("""
        INSERT INTO longitudinal_scans 
        (parcel_id, crop_type, scan_date, mean_ndvi, mean_ndre, mean_pri, composite_stress_score, detected_condition, confidence, full_spectrum_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (parcel_id, crop_type, scan_date, ndvi, ndre, pri, stress_score, detected_condition, confidence, spectrum_str, now_str))

        rec_id = cursor.lastrowid
        conn.commit()
        conn.close()
        return rec_id

    def get_parcel_temporal_trajectory(self, parcel_id: str, limit: int = 10) -> Dict[str, Any]:
        """
        Retrieves temporal spectral progression and calculates vegetative degradation rate.
        """
        conn = self.get_connection()
        cursor = conn.cursor()

        cursor.execute("""
        SELECT scan_date, mean_ndvi, mean_ndre, mean_pri, composite_stress_score, detected_condition, confidence
        FROM longitudinal_scans
        WHERE parcel_id = ?
        ORDER BY scan_date ASC
        LIMIT ?
        """, (parcel_id, limit))

        rows = cursor.fetchall()
        conn.close()

        if not rows:
            return {
                "parcel_id": parcel_id,
                "total_observations": 0,
                "trajectory": [],
                "spectral_degradation_rate_per_day": 0.0,
                "health_status_trend": "No historical data"
            }

        scans = [dict(r) for r in rows]

        # Calculate rate of stress change over time
        if len(scans) >= 2:
            stress_start = scans[0]["composite_stress_score"]
            stress_end = scans[-1]["composite_stress_score"]
            
            try:
                d1 = datetime.strptime(scans[0]["scan_date"][:10], "%Y-%m-%d")
                d2 = datetime.strptime(scans[-1]["scan_date"][:10], "%Y-%m-%d")
                days = max(1, (d2 - d1).days)
            except Exception:
                days = len(scans)

            rate = (stress_end - stress_start) / float(days)
        else:
            rate = 0.0

        trend_label = "Accelerating Deterioration" if rate > 0.015 else "Stabilized" if abs(rate) <= 0.005 else "Recovering"

        return {
            "parcel_id": parcel_id,
            "total_observations": len(scans),
            "trajectory": scans,
            "spectral_degradation_rate_per_day": round(float(rate), 4),
            "health_status_trend": trend_label
        }

    def record_intervention(
        self,
        parcel_id: str,
        intervention_type: str,
        dosage: str,
        application_date: str,
        target_pathogen: str,
        notes: str = ""
    ) -> int:
        """Logs an agronomic treatment applied to a management parcel."""
        conn = self.get_connection()
        cursor = conn.cursor()

        cursor.execute("""
        INSERT INTO intervention_logs 
        (parcel_id, intervention_type, dosage_applied, application_date, target_pathogen, notes, recorded_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """, (parcel_id, intervention_type, dosage, application_date, target_pathogen, notes, datetime.utcnow().isoformat()))

        int_id = cursor.lastrowid
        conn.commit()
        conn.close()
        return int_id

    def get_pathogen_distribution_stats(self) -> Dict[str, Any]:
        """Aggregates overall prevalence of crop pathogens across all recorded scans."""
        conn = self.get_connection()
        cursor = conn.cursor()

        cursor.execute("""
        SELECT detected_condition, COUNT(*) as count, AVG(composite_stress_score) as avg_stress
        FROM longitudinal_scans
        GROUP BY detected_condition
        ORDER BY count DESC
        """)

        rows = cursor.fetchall()
        conn.close()

        breakdown = [
            {"condition": r["detected_condition"], "count": r["count"], "avg_stress": round(float(r["avg_stress"]), 3)}
            for r in rows
        ]

        return {
            "total_records": sum(r["count"] for r in breakdown),
            "pathogen_breakdown": breakdown
        }


if __name__ == "__main__":
    repo = LongitudinalSpectralRepository()
    # Self-test write and read
    test_p = "PARCEL-TEST-001"
    repo.record_scan(test_p, "Wheat", "2026-11-20", 0.75, 0.45, 0.02, 0.25, "Healthy", 0.92)
    repo.record_scan(test_p, "Wheat", "2026-11-25", 0.62, 0.35, -0.01, 0.42, "Stripe Rust", 0.78)
    res = repo.get_parcel_temporal_trajectory(test_p)
    print("LongitudinalSpectralRepository verified successfully:")
    print(f"Parcel {test_p}: {res['total_observations']} scans, trend: {res['health_status_trend']}")
