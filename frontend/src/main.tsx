import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.tsx'
import { GlobalMathJax } from './components/GlobalMathJax'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <GlobalMathJax />
    <App />
  </React.StrictMode>,
)
