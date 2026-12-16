import { createRoot } from 'react-dom/client'
import './theme.css'
import App from './App'

document.documentElement.dataset.theme = localStorage.theme === 'dark' ? 'dark' : 'light'

createRoot(document.getElementById('root')!).render(<App />)
