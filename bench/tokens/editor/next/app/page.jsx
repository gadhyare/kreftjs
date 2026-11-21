'use client'

import { useEffect, useState } from 'react'
import styles from './editor.module.css'

const SAMPLE = `function greet(name) {
  return 'Hello, ' + name + '!'
}

console.log(greet('Kreft'))
`

export default function Editor() {
  const [code, setCode] = useState(SAMPLE)
  const [language, setLanguage] = useState('javascript')
  const [saved, setSaved] = useState(false)
  const [dark, setDark] = useState(false)

  useEffect(() => {
    const stored = localStorage.getItem('simple-editor')
    if (stored !== null) setCode(stored)
    const isDark = localStorage.getItem('editor-theme') === 'dark'
    setDark(isDark)
    document.documentElement.dataset.theme = isDark ? 'dark' : 'light'
  }, [])

  function save() {
    localStorage.setItem('simple-editor', code)
    setSaved(true)
    setTimeout(() => setSaved(false), 1600)
  }
  function reset() { setCode(SAMPLE); setSaved(false) }
  function download() {
    const ext = language === 'html' ? 'html' : language === 'css' ? 'css' : 'js'
    const url = URL.createObjectURL(new Blob([code], { type: 'text/plain' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `snippet.${ext}`
    a.click()
    URL.revokeObjectURL(url)
  }
  function toggleTheme() {
    const next = !dark
    setDark(next)
    localStorage.setItem('editor-theme', next ? 'dark' : 'light')
    document.documentElement.dataset.theme = next ? 'dark' : 'light'
  }
  const lines = code.split('\n')

  return (
    <main className={styles.app}>
      <header className={styles.bar}>
        <div className={styles.brand}><span className={styles.mark}>&lt;/&gt;</span><b>Kreft editor</b></div>
        <div className={styles.actions}>
          <select value={language} onChange={(e) => setLanguage(e.target.value)} aria-label="Language">
            <option value="javascript">JavaScript</option>
            <option value="html">HTML</option>
            <option value="css">CSS</option>
          </select>
          <button onClick={save}>{saved ? 'Saved' : 'Save'}</button>
          <button onClick={download}>Download</button>
          <button onClick={reset}>Reset</button>
          <button className={styles.icon} onClick={toggleTheme} aria-label="Toggle theme">{dark ? 'Light' : 'Dark'}</button>
        </div>
      </header>
      <section className={styles.workspace}>
        <pre className={styles.numbers} aria-hidden="true">{lines.map((_, i) => i + 1).join('\n')}</pre>
        <textarea value={code} onChange={(e) => { setCode(e.target.value); setSaved(false) }} spellCheck="false" aria-label="Code" className={styles.code} />
      </section>
      <footer className={styles.status}><span>{lines.length} lines</span><span>{code.length} characters</span><span>{saved ? 'Saved locally' : 'Local draft'}</span></footer>
    </main>
  )
}
