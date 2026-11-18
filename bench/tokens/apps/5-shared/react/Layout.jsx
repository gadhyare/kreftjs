import { createContext, useContext, useState } from 'react'

const Settings = createContext(null)

export function Layout({ children }) {
  const [theme, setTheme] = useState('light')
  return (
    <Settings.Provider value={{ theme, setTheme }}>
      <main className={theme}>
        <ThemeButton />
        {children}
      </main>
    </Settings.Provider>
  )
}

function ThemeButton() {
  const { theme, setTheme } = useContext(Settings)
  return <button onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>{theme}</button>
}
