import { useEffect, useState } from 'react'

export default function Posts() {
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [posts, setPosts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const t = setTimeout(() => setSearch(query), 300)
    return () => clearTimeout(t)
  }, [query])

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    fetch('/api/posts?q=' + encodeURIComponent(search), { signal: controller.signal })
      .then((r) => { if (!r.ok) throw new Error(r.statusText); return r.json() })
      .then(setPosts)
      .catch((e) => { if (e.name !== 'AbortError') setError(e) })
      .finally(() => setLoading(false))
    return () => controller.abort()
  }, [search, attempt])

  return (
    <>
      <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" />
      {loading ? (
        <p>Loading…</p>
      ) : error ? (
        <p>Failed: {error.message} <button onClick={() => setAttempt(attempt + 1)}>Retry</button></p>
      ) : (
        <ul>
          {posts.length ? posts.map((post) => <li key={post.id}>{post.title}</li>) : <li>No posts</li>}
        </ul>
      )}
    </>
  )
}
