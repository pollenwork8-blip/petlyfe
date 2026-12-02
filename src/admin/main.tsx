import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { AdminConsole } from './AdminConsole'
import './admin.css'

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root element')

createRoot(root).render(
  <StrictMode>
    <AdminConsole />
  </StrictMode>,
)
