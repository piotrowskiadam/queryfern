import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { ExplorePage } from './pages/ExplorePage';
import { ListsPage } from './pages/ListsPage';
import { ListDetailPage } from './pages/ListDetailPage';
import { SettingsPage } from './pages/SettingsPage';
import { ReportsPage } from './pages/ReportsPage';
import { LocalReportPage } from './pages/LocalReportPage';
import { PublishLocalReportButton } from './components/PublishLocalReportButton';

export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<ExplorePage />} />
        <Route path="lists" element={<ListsPage />} />
        <Route path="lists/:id" element={<ListDetailPage headerActions={(list) => <PublishLocalReportButton list={list} />} />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
      <Route path="/reports/:id" element={<LocalReportPage />} />
    </Routes>
  );
}
