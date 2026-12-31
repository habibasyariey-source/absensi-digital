/**
 * ABSENSI DIGITAL PRO — Shared Stylesheet (assets/css/style.css)
 * Mendukung komponen dashboard, kartu statistik 3D, tabel responsif,
 * dan animasi halus setelah pengguna berhasil login.
 */
.adp-dashboard-shell {
  min-height: 100dvh;
  display: grid;
  grid-template-columns: 260px 1fr;
  background: var(--bg-canvas);
}

.adp-sidebar {
  background: #0b132b;
  color: #e2e8f0;
  padding: 20px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.adp-nav-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  color: #cbd5e1;
  text-decoration: none;
  font-size: 0.88rem;
  font-weight: 600;
  cursor: pointer;
  border: 0;
  background: transparent;
  width: 100%;
  text-align: left;
  transition: background-color 0.2s ease, color 0.2s ease;
}

.adp-nav-item:hover,
.adp-nav-item.is-active {
  background: rgba(5, 150, 105, 0.2);
  color: #34d399;
}

.adp-main {
  padding: clamp(16px, 3vw, 28px);
  overflow-x: hidden;
}

.adp-stats-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 16px;
}

.adp-stat-card {
  background: var(--surface);
  border: 1px solid var(--border-soft);
  border-radius: 16px;
  padding: 18px;
  box-shadow: 0 10px 26px rgba(15, 23, 42, 0.06);
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.adp-stat-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 16px 34px rgba(15, 23, 42, 0.1);
}

.adp-stat-label {
  font-size: 0.8rem;
  color: var(--text-muted);
  font-weight: 600;
}

.adp-stat-value {
  margin-top: 6px;
  font-size: 1.65rem;
  font-weight: 800;
  color: var(--text-main);
}

.adp-table-wrap {
  width: 100%;
  overflow-x: auto;
  border-radius: 14px;
  border: 1px solid var(--border-soft);
  background: var(--surface);
}

.adp-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.86rem;
}

.adp-table th,
.adp-table td {
  padding: 12px 14px;
  text-align: left;
  border-bottom: 1px solid var(--border-soft);
  white-space: nowrap;
}

.adp-table th {
  background: var(--surface-muted);
  font-weight: 700;
  color: var(--text-muted);
}

@media (max-width: 900px) {
  .adp-dashboard-shell {
    grid-template-columns: 1fr;
  }
  .adp-sidebar {
    flex-direction: row;
    overflow-x: auto;
    padding: 10px;
  }
}