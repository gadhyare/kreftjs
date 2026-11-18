import { useEffect, useState } from 'react'

export default function Stats() {
  const [stats, setStats] = useState(null)
  const [updated, setUpdated] = useState(new Date())

  useEffect(() => {
    const load = () => fetch('/api/stats').then((r) => r.json()).then((data) => {
      setStats(data)
      setUpdated(new Date())
    })
    load()
    const id = setInterval(load, 30000)
    return () => clearInterval(id)
  }, [])

  return (
    <>
      <p>Visitors: {stats ? stats.visitors : '…'}</p>
      <small>Updated {updated.toLocaleTimeString()}</small>
    </>
  )
}
