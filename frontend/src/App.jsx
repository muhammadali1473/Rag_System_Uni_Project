import { Route, Routes } from 'react-router-dom'
import AppLayout from './layouts/AppLayout'
import Dashboard from './pages/Dashboard'
import Chat from './pages/Chat'
import Documents from './pages/Documents'
import History from './pages/History'
import DataLab from './pages/DataLab'
import MLLab from './pages/MLLab'
import DLLab from './pages/DLLab'
import Analytics from './pages/Analytics'
import SettingsPage from './pages/Settings'

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<Dashboard />} />
        <Route path="chat" element={<Chat />} />
        <Route path="chat/:id" element={<Chat />} />
        <Route path="assistant" element={<Chat assistant />} />
        <Route path="documents" element={<Documents />} />
        <Route path="history" element={<History />} />
        <Route path="data-lab" element={<DataLab />} />
        <Route path="ml-lab" element={<MLLab />} />
        <Route path="dl-lab" element={<DLLab />} />
        <Route path="analytics" element={<Analytics />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<Dashboard />} />
      </Route>
    </Routes>
  )
}
